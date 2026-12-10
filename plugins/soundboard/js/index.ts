/** Vecon Soundboard JavaScript entry point. */

const MAX_LOG_ENTRIES = 200
const logEntries: string[] = []
const logSubscribers = new Set<(entries: string[]) => void>()

const TARGET_MODULES = [
	'modules/voice_panel/native/VoicePanelUI.tsx',
	'modules/voice_panel/native/controls/VoicePanelControls.tsx',
	'modules/voice_panel/native/controls/VoicePanelFloatingCTAContainer.tsx',
	'modules/voice_panel/native/controls/buttons/VoicePanelSoundboardButton.tsx',
]

function addDebugLog(message: string) {
	const timestamp = new Date().toLocaleTimeString()
	logEntries.push(`[${timestamp}] ${message}`)
	if (logEntries.length > MAX_LOG_ENTRIES) logEntries.splice(0, logEntries.length - MAX_LOG_ENTRIES)
	for (const subscriber of logSubscribers) subscriber([...logEntries])
}

function clearDebugLogs() {
	logEntries.length = 0
	for (const subscriber of logSubscribers) subscriber([])
}

function DebugSettings({ api }: { api: any }) {
	const React = api.unscoped.react.React
	const Native = api.unscoped.react.ReactNative
	const [entries, setEntries] = React.useState([...logEntries].reverse())
	React.useEffect(() => {
		const update = (nextEntries: string[]) => setEntries([...nextEntries].reverse())
		logSubscribers.add(update)
		return () => { logSubscribers.delete(update) }
	}, [])
	const copyLogs = () => api.unscoped.externals.ReactNativeClipboard.Clipboard.setString(logEntries.join("\n"))
	const buttonStyle = { backgroundColor: '#5865f2', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 8, alignItems: 'center' as const }
	return React.createElement(
		Native.ScrollView,
		{ contentContainerStyle: { padding: 16, gap: 12 } },
		React.createElement(Native.View, { style: { gap: 4 } },
			React.createElement(Native.Text, { style: { fontSize: 20, fontWeight: '700', color: '#ffffff' } }, 'Vecon Soundboard Debug'),
			React.createElement(Native.Text, { style: { color: '#a1a1aa' } }, 'Live plugin diagnostics. Maximum 200 entries.')),
		React.createElement(Native.View, { style: { flexDirection: 'row', gap: 8 } },
			React.createElement(Native.Pressable, { onPress: copyLogs, style: [buttonStyle, { flex: 1 }] },
				React.createElement(Native.Text, { style: { color: '#ffffff', fontWeight: '600' } }, 'Copy logs')),
			React.createElement(Native.Pressable, { onPress: clearDebugLogs, style: [buttonStyle, { flex: 1, backgroundColor: '#4b5563' }] },
				React.createElement(Native.Text, { style: { color: '#ffffff', fontWeight: '600' } }, 'Clear logs'))),
		React.createElement(Native.View, { style: { backgroundColor: '#18181b', borderRadius: 8, padding: 12, minHeight: 180, gap: 8 } },
			entries.length === 0
				? React.createElement(Native.Text, { style: { color: '#a1a1aa' } }, 'No logs yet.')
				: entries.map((entry: string, index: number) => React.createElement(Native.Text, {
					key: `${index}-${entry}`, selectable: true,
					style: { color: '#e4e4e7', fontSize: 12, fontFamily: 'monospace' },
				}, entry))))
}

function describeValue(label: string, value: any) {
	if (typeof value === 'function') {
		addDebugLog(`  ${label}: function ${value.displayName || value.name || '(anonymous)'}`)
		const prototype = value.prototype
		if (prototype) addDebugLog(`    prototype keys: ${Object.keys(prototype).join(', ') || '(none)'}`)
		return
	}
	if (value && typeof value === 'object') {
		// React.memo and React.forwardRef components are objects that wrap the real function.
		const inner = value.type ?? value.render
		if (value.$$typeof && typeof inner === 'function')
			addDebugLog(`  ${label}: wrapped component ${inner.displayName || inner.name || '(anonymous)'}`)
		addDebugLog(`  ${label}: object keys [${Object.keys(value).slice(0, 30).join(', ') || '(none)'}]`)
		return
	}
	addDebugLog(`  ${label}: ${String(value)} (type ${typeof value})`)
}

function inspectModule(path: string, exports: any, id: unknown) {
	try {
		const exportType = exports === null ? 'null' : typeof exports
		let exportNames: string[] = []
		try {
			if (exports && (exportType === 'object' || exportType === 'function')) exportNames = Object.getOwnPropertyNames(exports)
		} catch (error) {
			addDebugLog(`  Could not enumerate exports: ${String(error)}`)
		}
		addDebugLog(`INSPECT ${path} [${String(id)}] exports type: ${exportType}; own properties: ${exportNames.join(', ') || '(none)'}`)
		if (exportType === 'function') {
			addDebugLog(`  module export function name: ${exports.name || '(anonymous)'}`)
			describeValue('module export', exports)
		}
		if (exports && (exportType === 'object' || exportType === 'function')) {
			try {
				if ('default' in exports) describeValue('default export', exports.default)
				else addDebugLog('  no default property')
				for (const name of exportNames) if (name !== 'default') describeValue(name, exports[name])
			} catch (error) {
				addDebugLog(`  Export inspection failed: ${String(error)}`)
			}
		}
	} catch (error) {
		addDebugLog(`Module inspection failed for ${path}: ${String(error)}`)
	}
}

export default plugin({
	SettingsComponent: DebugSettings,
	start(api) {
		addDebugLog('JavaScript plugin started')
		const unscoped = api.unscoped
		addDebugLog(`Available API namespaces: ${Object.keys(unscoped ?? {}).sort().join(', ')}`)
		// Waits until each module has finished initializing. Reading it any earlier
		// (as onModuleFinishedImporting does) only shows the `__esModule` marker.
		const { getModuleWithImportedPath } = unscoped.discord.utils.modules.finders
		for (const path of TARGET_MODULES)
			api.cleanup(getModuleWithImportedPath(path, (exports: any, id: unknown) => inspectModule(path, exports, id)))
		addDebugLog('Watching target voice-panel modules (join a voice call to load them)')
	},
	stop() { addDebugLog('JavaScript plugin stopped') },
})
