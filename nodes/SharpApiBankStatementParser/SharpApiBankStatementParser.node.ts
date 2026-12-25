import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import {
	FILE_INPUT_PROPERTIES,
	sharpApiPoll,
	sharpApiUpload,
	toNodeError,
} from '../shared/GenericFunctions';

const ENDPOINT = '/finance/parse_bank_statement';

/** Scanned statements go through OCR first, so they take longer than other SharpAPI jobs. */
const DEFAULT_MAX_WAIT = 900;

/**
 * One row per transaction, each carrying the statement it came from, so a
 * spreadsheet row makes sense on its own.
 */
function transactionRows(statement: IDataObject): IDataObject[] {
	const account = (statement.account ?? {}) as IDataObject;
	const period = (statement.period ?? {}) as IDataObject;
	const reconciliation = (statement.reconciliation ?? {}) as IDataObject;
	const transactions = (statement.transactions ?? []) as IDataObject[];

	return transactions.map((transaction) => ({
		...transaction,
		statement_iban: account.iban ?? null,
		statement_currency: account.currency ?? null,
		statement_period_from: period.from ?? null,
		statement_period_to: period.to ?? null,
		statement_balanced: reconciliation.balanced ?? null,
	}));
}

export class SharpApiBankStatementParser implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Bank Statement Parser',
		name: 'sharpApiBankStatementParser',
		icon: { light: 'file:bank-statement-parser.svg', dark: 'file:bank-statement-parser.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["inputType"] === "url" ? "From URL" : "From binary field"}}',
		description: 'Turn PDF, scanned and CSV bank statements into categorized transactions with a balance check, powered by SharpAPI',
		usableAsTool: true,
		defaults: {
			name: 'Bank Statement Parser',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'sharpApiBankStatementParserApi',
				required: true,
			},
		],
		properties: [
			...FILE_INPUT_PROPERTIES,
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				options: [
					{
						displayName: 'Categories',
						name: 'categories',
						type: 'string',
						default: '',
						placeholder: 'e.g. Software, Payroll, Rent, Other',
						description: 'Your own categories, such as your chart of accounts, replacing the built-in list. Comma-separated or a JSON array, max 50.',
					},
					{
						displayName: 'Max Wait Time (Seconds)',
						name: 'maxWait',
						type: 'number',
						typeOptions: {
							minValue: 10,
						},
						default: DEFAULT_MAX_WAIT,
						description: 'How long to keep polling before the node fails',
					},
					{
						displayName: 'Output',
						name: 'output',
						type: 'options',
						options: [
							{
								name: 'One Item per Transaction',
								value: 'transactions',
								description: 'Each transaction is its own item, ready to append to a spreadsheet or accounting tool',
							},
							{
								name: 'Whole Statement',
								value: 'statement',
								description: 'One item with the account, balances, reconciliation and all transactions',
							},
						],
						default: 'statement',
						description: 'How the parsed statement is split into items. Applies only while Simplify Output is on.',
					},
					{
						displayName: 'Poll Interval (Seconds)',
						name: 'pollInterval',
						type: 'number',
						typeOptions: {
							minValue: 1,
						},
						default: 5,
						description: 'How long to wait between job status checks when the API sends no Retry-After header',
					},
					{
						displayName: 'Simplify Output',
						name: 'simplify',
						type: 'boolean',
						default: true,
						description: 'Whether to return only the parsed result instead of the full job envelope',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const options = this.getNodeParameter('options', i, {}) as IDataObject;
				const simplify = options.simplify !== false;
				const pollInterval = (options.pollInterval as number) ?? 5;
				const maxWait = (options.maxWait as number) ?? DEFAULT_MAX_WAIT;

				const fields: IDataObject = {
					// An expression may hand over a real array, which the API takes as JSON.
					categories: Array.isArray(options.categories)
						? JSON.stringify(options.categories)
						: options.categories,
				};

				const statusUrl = await sharpApiUpload.call(this, ENDPOINT, i, fields);
				const attributes = await sharpApiPoll.call(this, statusUrl, i, pollInterval, maxWait);
				const statement = (attributes.result ?? {}) as IDataObject;

				// SharpAPI erases statements after 7 days and answers with a notice instead.
				if (statement.expired === true) {
					throw new NodeOperationError(this.getNode(), 'The parsed statement is no longer available', {
						itemIndex: i,
						description: statement.message as string,
					});
				}

				let output: IDataObject[] = [statement];
				if (!simplify) {
					output = [attributes];
				} else if (options.output === 'transactions') {
					output = transactionRows(statement);
				}

				for (const json of output) {
					returnData.push({ json, pairedItem: { item: i } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}

				throw toNodeError.call(this, error, i);
			}
		}

		return [returnData];
	}
}
