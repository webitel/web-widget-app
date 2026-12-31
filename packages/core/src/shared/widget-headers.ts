// The app and device the gateway binds a session to. The sdk's own requests
// get them from its config; these go to requests sent past it.
export function widgetHeaders(
	clientId: string,
	deviceId: string,
): Record<string, string> {
	return {
		'X-Webitel-Client': clientId,
		'X-Webitel-Device': deviceId,
	};
}
