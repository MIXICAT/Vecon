/** Floating soundboard button drawn over the voice call screen. */

export function createFloatingSoundboard(React: any, Native: any, onShown: () => void, onBeep: (report: (text: string) => void) => void) {
	const h = React.createElement

	return function FloatingSoundboard() {
		const [open, setOpen] = React.useState(false)
		const [status, setStatus] = React.useState('Unmute, then tap to send a test tone.')
		React.useEffect(onShown, [])

		// `box-none` lets touches outside the button and list reach the call screen.
		return h(Native.View, {
			pointerEvents: 'box-none',
			style: { position: 'absolute', right: 16, bottom: 140, alignItems: 'flex-end', gap: 8, zIndex: 1000, elevation: 1000 },
		},
			open
				? h(Native.View, { style: { width: 220, backgroundColor: '#18181b', borderRadius: 12, padding: 12, gap: 4 } },
					h(Native.Text, { style: { color: '#ffffff', fontWeight: '700' } }, 'Soundboard'),
					h(Native.Pressable, {
						onPress: () => onBeep(setStatus),
						accessibilityRole: 'button',
						style: { backgroundColor: '#5865f2', borderRadius: 8, paddingVertical: 8, alignItems: 'center' },
					},
						h(Native.Text, { style: { color: '#ffffff', fontWeight: '600' } }, 'Test beep')),
					h(Native.Text, { selectable: true, style: { color: '#a1a1aa', fontSize: 12 } }, status))
				: null,
			h(Native.Pressable, {
				onPress: () => setOpen((value: boolean) => !value),
				accessibilityRole: 'button',
				accessibilityLabel: 'Vecon Soundboard',
				style: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#5865f2', alignItems: 'center', justifyContent: 'center' },
			},
				h(Native.Text, { style: { fontSize: 22 } }, open ? '✕' : '🔊')))
	}
}
