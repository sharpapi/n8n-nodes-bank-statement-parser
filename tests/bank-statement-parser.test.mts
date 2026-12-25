import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import type { NodeApiError, NodeOperationError } from 'n8n-workflow';

import { SharpApiBankStatementParser } from '../nodes/SharpApiBankStatementParser/SharpApiBankStatementParser.node';

import {
	createMockExecuteFunctions,
	dispatched,
	jobStatus,
	runWithTimers,
	type MockContext,
} from './helpers/mock-execute';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const STATEMENT = {
	account: { holder: 'Example Ltd', bank: 'Example Bank', iban: 'GB33BUKB20201555555555', currency: 'GBP' },
	period: { from: '2026-11-01', to: '2026-11-30' },
	transactions: [
		{ date: '2026-11-03', description: 'Cloud hosting', amount: -42.1, category: 'software_subscriptions' },
		{ date: '2026-11-05', description: 'Invoice 17', amount: 900, category: 'sales_revenue' },
	],
	reconciliation: { balanced: false, difference: 12.5, suspect_pages: [2] },
};

function parse(options: Record<string, unknown>, result: unknown = STATEMENT) {
	const context = createMockExecuteFunctions({
		params: { binaryPropertyName: 'data', options },
		responses: [dispatched(), jobStatus('success', { result })],
	});
	return { context, run: runWithTimers(new SharpApiBankStatementParser().execute.call(context as never)) };
}

const submittedForm = (context: MockContext) => context.calls[0].body as FormData;

describe('Output', () => {
	it('returns the whole statement as one item by default', async () => {
		const [items] = await parse({}).run;

		expect(items).toHaveLength(1);
		expect(items[0].json).toEqual(STATEMENT);
	});

	it('emits one self-contained item per transaction', async () => {
		const [items] = await parse({ output: 'transactions' }).run;

		expect(items).toHaveLength(2);
		expect(items[0]).toEqual({
			json: {
				...STATEMENT.transactions[0],
				statement_iban: 'GB33BUKB20201555555555',
				statement_currency: 'GBP',
				statement_period_from: '2026-11-01',
				statement_period_to: '2026-11-30',
				statement_balanced: false,
			},
			pairedItem: { item: 0 },
		});
		expect(items[1].json).toMatchObject({ description: 'Invoice 17', statement_balanced: false });
	});

	it('keeps every column when the statement prints no account details', async () => {
		const [items] = await parse({ output: 'transactions' }, { transactions: [{ amount: 1 }] }).run;

		expect(items[0].json).toEqual({
			amount: 1,
			statement_iban: null,
			statement_currency: null,
			statement_period_from: null,
			statement_period_to: null,
			statement_balanced: null,
		});
	});

	it('returns the full job envelope when Simplify Output is off, whatever Output says', async () => {
		const [items] = await parse({ output: 'transactions', simplify: false }).run;

		expect(items).toHaveLength(1);
		expect(items[0].json).toMatchObject({ status: 'success', result: STATEMENT });
	});
});

describe('Categories', () => {
	it('sends typed categories as they are', async () => {
		const { context, run } = parse({ categories: 'Software, Payroll' });
		await run;

		expect(submittedForm(context).get('categories')).toBe('Software, Payroll');
	});

	it('sends an array from an expression as JSON', async () => {
		const { context, run } = parse({ categories: ['Travel, local', 'Payroll'] });
		await run;

		expect(submittedForm(context).get('categories')).toBe('["Travel, local","Payroll"]');
	});

	it('is left out when empty, so the built-in list applies', async () => {
		const { context, run } = parse({ categories: '' });
		await run;

		expect(submittedForm(context).has('categories')).toBe(false);
	});
});

it('reports an erased result instead of returning the notice as a statement', async () => {
	const error = await parse({}, { expired: true, message: 'This result was deleted.' }).run.catch(
		(caught: NodeOperationError) => caught,
	);

	expect((error as NodeOperationError).message).toContain('no longer available');
	expect((error as NodeOperationError).description).toBe('This result was deleted.');
});

it('waits up to 15 minutes by default, since scans go through OCR', async () => {
	const context = createMockExecuteFunctions({
		params: { binaryPropertyName: 'data', options: { pollInterval: 100 } },
		responses: [dispatched(), ...Array.from({ length: 9 }, () => jobStatus('pending'))],
	});

	await expect(
		runWithTimers(new SharpApiBankStatementParser().execute.call(context as never)),
	).rejects.toThrow('did not finish within 900 seconds');
});

it('shows why SharpAPI refused the file, not just the status code', async () => {
	const message = 'Parsing this statement needs about 9000 words, but only 12 words are left.';
	const context = createMockExecuteFunctions({
		params: { binaryPropertyName: 'data', options: {} },
		// The shape in which n8n's request helper reports a non-2xx answer.
		responses: [
			Object.assign(new Error('Request failed with status code 402'), {
				response: { status: 402, data: { message } },
			}),
		],
	});

	const error = await runWithTimers(
		new SharpApiBankStatementParser().execute.call(context as never),
	).catch((caught: NodeApiError) => caught);

	expect((error as NodeApiError).httpCode).toBe('402');
	expect((error as NodeApiError).description).toBe(message);
});
