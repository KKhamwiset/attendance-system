/** An error with an HTTP status whose message (Thai) is safe to show to the user as-is. */
export class HttpError extends Error {
	constructor(
		public code: number,
		message: string
	) {
		super(message);
	}
}
