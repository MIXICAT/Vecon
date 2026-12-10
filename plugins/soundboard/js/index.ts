/** Vecon Soundboard JavaScript entry point. */

const MAX_LOG_ENTRIES = 200
const logEntries: string[] = []
const logSubscribers = new Set<(entries: string[]) => void>()

function addDebugLog(message: string) {
	const timestamp = new Date().toLocaleTimeString()
	logEntries.push(`[${timestamp}] ${message}`)
	if (logEntries.length > MAX_LOG_ENTRIES) {
		logEntries.splice(0, logEntries.length - MAX_LOG_ENTRIES)
	}
	for (const subscriber of logSubscribers) subscriber([...logEntries])
}

function clearDebugLogs() {
	logEntries.length = 0
	for (const subscriber of logSubscribers) subscriber([])
}

function DebugSettings({ api }: { api: any }) {
	// Plugin APIs are scoped. Shared APIs live under api.unscoped.
	const React = api.unscoped.react.React
	const Native = api.unscoped.react.ReactNative
	const [entries, setEntries] = React.useState([...logEntries].reverse())

	React.useEffect(() => {
		const update = (nextEntries: string[]) => setEntries([...nextEntries].reverse())
		logSubscribers.add(update)
		return () => { logSubscribers.delete(update) }
	}, [])

	const copyLogs = () => {
		api.unscoped.externals.ReactNativeClipboard.Clipboard.setString(logEntries.join("\n"))
	}

	const buttonStyle = {
		backgroundColor: '#5865f2',
		paddingVertical: 10,
		paddingHorizontal: 14,
		borderRadius: 8,
		alignItems: 'center' as const,
	}

	return React.createElement(
		Native.ScrollView,
		{ contentContainerStyle: { padding: 16, gap: 12 } },
		React.createElement(
			Native.View,
			{ style: { gap: 4 } },
			React.createElement(Native.Text, { style: { fontSize: 20, fontWeight: '700', color: '#ffffff' } }, 'Vecon Soundboard Debug'),
			React.createElement(Native.Text, { style: { color: '#a1a1aa' } }, 'Live plugin diagnostics. Maximum 200 entries.'),
		),
		React.createElement(
			Native.View,
			{ style: { flexDirection: 'row', gap: 8 } },
			React.createElement(Native.Pressable, { onPress: copyLogs, style: [buttonStyle, { flex: 1 }] },
				React.createElement(Native.Text, { style: { color: '#ffffff', fontWeight: '600' } }, 'Copy logs')),
			React.createElement(Native.Pressable, { onPress: clearDebugLogs, style: [buttonStyle, { flex: 1, backgroundColor: '#4b5563' }] },
				React.createElement(Native.Text, { style: { color: '#ffffff', fontWeight: '600' } }, 'Clear logs')),
		),
		React.createElement(
			Native.View,
			{ style: { backgroundColor: '#18181b', borderRadius: 8, padding: 12, minHeight: 180, gap: 8 } },
			entries.length === 0
				? React.createElement(Native.Text, { style: { color: '#a1a1aa' } }, 'No logs yet.')
				: entries.map((entry: string, index: number) =>
					React.createElement(Native.Text, {
						key: `${index}-${entry}`,
						selectable: true,
						style: { color: '#e4e4e7', fontSize: 12, fontFamily: 'monospace' },
					}, entry)),
		),
	)
}

export default plugin({
	SettingsComponent: DebugSettings,
	start(api) {
		addDebugLog('JavaScript plugin started')

		const namespaces = Object.keys(api.unscoped ?? {}).sort()
		addDebugLog(`Available API namespaces: ${namespaces.join(', ') || '(none)'}`)

		const discord = api.unscoped.discord
		const subscribe = discord?.utils?.modules?.metro?.subscriptions?.onModuleFinishedImporting
		if (typeof subscribe === 'function') {
			const unsubscribe = subscribe((moduleId, path) => {
				if (/voice|call/i.test(path)) {
					addDebugLog(`Candidate voice/call module: ${String(moduleId)} — ${path}`)
				}
			})
			api.cleanup(unsubscribe)
			addDebugLog('Watching for Discord voice/call modules')
		} else {
			addDebugLog('Discord module subscription API is unavailable')
		}
	},
	stop() {
		addDebugLog('JavaScript plugin stopped')
	},
})
