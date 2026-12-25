/**
 * The node under test, and what the shared suites need to know about it.
 *
 * Every other file in tests/ except the node's own <package>.test.mts is
 * identical in the SharpAPI node repositories, because they exercise
 * nodes/shared/, which is identical too. This file is what differs.
 */
export { SharpApiBankStatementParser as NodeUnderTest } from '../../nodes/SharpApiBankStatementParser/SharpApiBankStatementParser.node';

export const ENDPOINT_PATH = '/finance/parse_bank_statement';

/** The parameters every run needs, besides `options`. */
export const BASE_PARAMS = { binaryPropertyName: 'data' };
