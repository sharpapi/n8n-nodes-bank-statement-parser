import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';

import { BASE_PARAMS, ENDPOINT_PATH, NodeUnderTest } from './helpers/node';

import {
	createMockExecuteFunctions,
	dispatched,
	jobStatus,
	runWithTimers,
} from './helpers/mock-execute';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('submitting a job', () => {
	it('posts the file to the endpoint the spec declares', async () => {
		const context = createMockExecuteFunctions({
			params: { ...BASE_PARAMS, options: {} },
			responses: [dispatched(), jobStatus('success', { result: '{}' })],
		});

		await runWithTimers(new NodeUnderTest().execute.call(context as never));

		const submit = context.calls[0];
		expect(submit.method).toBe('POST');
		expect(submit.url).toBe(`https://sharpapi.com/api/v1${ENDPOINT_PATH}`);
	});

	it('sends a FormData body carrying the file under the "file" key', async () => {
		const context = createMockExecuteFunctions({
			params: { ...BASE_PARAMS, options: {} },
			responses: [dispatched(), jobStatus('success', { result: '{}' })],
			binary: { mimeType: 'application/pdf', fileName: 'alice-cv.pdf', contents: '%PDF-1.4' },
		});

		await runWithTimers(new NodeUnderTest().execute.call(context as never));

		const body = context.calls[0].body as FormData;
		expect(body).toBeInstanceOf(FormData);

		const file = body.get('file') as File;
		expect(file).toBeInstanceOf(Blob);
		expect(file.type).toBe('application/pdf');
		expect(await file.text()).toBe('%PDF-1.4');
		// The filename is what SharpAPI echoes back in the job record.
		expect((file as File).name).toBe('alice-cv.pdf');
	});

	it('never sets Content-Type by hand, so the multipart boundary survives', async () => {
		const context = createMockExecuteFunctions({
			params: { ...BASE_PARAMS, options: {} },
			responses: [dispatched(), jobStatus('success', { result: '{}' })],
		});

		await runWithTimers(new NodeUnderTest().execute.call(context as never));

		const headerNames = Object.keys(context.calls[0].headers ?? {}).map((name) =>
			name.toLowerCase(),
		);
		expect(headerNames).not.toContain('content-type');
		expect(context.calls[0].headers).toMatchObject({ Accept: 'application/json' });
	});
});

describe('credential wiring', () => {
	it('honours a custom base URL and strips its trailing slash', async () => {
		const context = createMockExecuteFunctions({
			params: { ...BASE_PARAMS, options: {} },
			credentials: { apiKey: 'k', baseUrl: 'https://eu.sharpapi.com/api/v1/' },
			responses: [dispatched(), jobStatus('success', { result: '{}' })],
		});

		await runWithTimers(new NodeUnderTest().execute.call(context as never));

		expect(context.calls[0].url).toBe(`https://eu.sharpapi.com/api/v1${ENDPOINT_PATH}`);
	});
});
