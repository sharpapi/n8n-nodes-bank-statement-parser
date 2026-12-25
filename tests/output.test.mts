import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { NodeOperationError } from 'n8n-workflow';

import { BASE_PARAMS, NodeUnderTest } from './helpers/node';

import {
	createMockExecuteFunctions,
	dispatched,
	jobStatus,
	runWithTimers,
} from './helpers/mock-execute';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('item shape', () => {
	it('emits one output item per input item', async () => {
		const context = createMockExecuteFunctions({
			params: { ...BASE_PARAMS, options: {} },
			items: [{ json: {} }, { json: {} }],
			responses: [
				dispatched(),
				jobStatus('success', { result: '{"candidate_name":"Alice"}' }),
				dispatched(),
				jobStatus('success', { result: '{"candidate_name":"Bob"}' }),
			],
		});

		const [items] = await runWithTimers(new NodeUnderTest().execute.call(context as never));

		expect(items).toHaveLength(2);
		expect(items[1].pairedItem).toEqual({ item: 1 });
	});
});

describe('Simplify Output', () => {
	it('returns the full job envelope when turned off', async () => {
		const context = createMockExecuteFunctions({
			params: { ...BASE_PARAMS, options: { simplify: false } },
			responses: [dispatched(), jobStatus('success', { result: '{"candidate_name":"Alice"}' })],
		});

		const [items] = await runWithTimers(new NodeUnderTest().execute.call(context as never));

		expect(items).toHaveLength(1);
		expect(items[0].json).toMatchObject({
			status: 'success',
			type: 'test_job',
			result: { candidate_name: 'Alice' },
		});
	});

	it('returns only the result by default', async () => {
		const context = createMockExecuteFunctions({
			params: { ...BASE_PARAMS, options: {} },
			responses: [dispatched(), jobStatus('success', { result: '{"candidate_name":"Alice"}' })],
		});

		const [items] = await runWithTimers(new NodeUnderTest().execute.call(context as never));

		expect(items[0].json).not.toHaveProperty('status');
	});
});

describe('error handling', () => {
	it('turns a failure into an { error } item when Continue On Fail is set', async () => {
		const context = createMockExecuteFunctions({
			params: { ...BASE_PARAMS, options: {} },
			continueOnFail: true,
			responses: [dispatched(), jobStatus('failed', { error: 'Unreadable document' })],
		});

		const [items] = await runWithTimers(new NodeUnderTest().execute.call(context as never));

		expect(items).toHaveLength(1);
		expect(items[0].json).toHaveProperty('error');
		expect((items[0].json as { error: string }).error).toContain('failed');
	});

	it('throws instead when Continue On Fail is not set', async () => {
		const context = createMockExecuteFunctions({
			params: { ...BASE_PARAMS, options: {} },
			responses: [dispatched(), jobStatus('failed', { error: 'Unreadable document' })],
		});

		await expect(
			runWithTimers(new NodeUnderTest().execute.call(context as never)),
		).rejects.toThrow();
	});

	it('errors clearly when the dispatch response says nothing about the job', async () => {
		// Neither a job id to build a status URL from, nor an advertised one.
		const context = createMockExecuteFunctions({
			params: { ...BASE_PARAMS, options: {} },
			responses: [{ message: 'accepted' }],
		});

		const error = await runWithTimers(
			new NodeUnderTest().execute.call(context as never),
		).catch((caught: NodeOperationError) => caught);

		expect(error).toBeInstanceOf(NodeOperationError);
		expect((error as NodeOperationError).message).toContain('where to collect the result');
		expect(context.calls).toHaveLength(1);
	});

	it('names the missing binary field when the input item has no file', async () => {
		const context = createMockExecuteFunctions({
			params: { ...BASE_PARAMS, binaryPropertyName: 'attachment_1', options: {} },
			binary: null,
			responses: [],
		});

		const error = await runWithTimers(
			new NodeUnderTest().execute.call(context as never),
		).catch((caught: Error) => caught);

		expect((error as Error).message).toContain('attachment_1');
		expect(context.calls).toHaveLength(0);
	});
});
