/** Floating soundboard button and panel drawn over the voice call screen. */

export type SoundboardState = {
	sounds: string[]
	playing: string
	replaceMic: boolean
	volume: number
	recorder: string
}

export type CallNative = (method: string, ...args: unknown[]) => Promise<any>

export function createFloatingSoundboard(React: any, Native: any, call: CallNative, log: (message: string) => void) {
	const h = React.createElement

	const button = (label: string, onPress: () => void, color = '#3f3f46') =>
		h(Native.Pressable, {
			onPress,
			accessibilityRole: 'button',
			style: { flex: 1, backgroundColor: color, borderRadius: 8, paddingVertical: 8, alignItems: 'center' },
		},
			h(Native.Text, { style: { color: '#ffffff', fontWeight: '600' } }, label))

	function Panel() {
		const [state, setState] = React.useState(null as SoundboardState | null)
		const [problem, setProblem] = React.useState('')

		const run = async (method: string, ...args: unknown[]) => {
			try {
				setProblem('')
				await call(method, ...args)
				setState(await call('state'))
			} catch (error) {
				log(`${method} failed: ${String(error)}`)
				setProblem(String(error))
			}
		}

		// Polls so that imported files and finished sounds show up.
		React.useEffect(() => {
			let alive = true
			const refresh = async () => {
				try {
					const next = await call('state')
					if (alive) setState(next)
				} catch (error) {
					if (alive) setProblem(String(error))
				}
			}
			refresh()
			const timer = setInterval(refresh, 700)
			return () => {
				alive = false
				clearInterval(timer)
			}
		}, [])

		const text = (value: string, color = '#a1a1aa') => h(Native.Text, { style: { color, fontSize: 12 } }, value)
		const volume = state?.volume ?? 1

		return h(Native.View, { style: { width: 260, backgroundColor: '#18181b', borderRadius: 12, padding: 12, gap: 8 } },
			h(Native.Text, { style: { color: '#ffffff', fontWeight: '700' } }, 'Soundboard'),
			h(Native.View, { style: { flexDirection: 'row', gap: 8 } },
				button('Import', () => run('import'), '#5865f2'),
				button('Stop', () => run('stop'), '#da373c')),
			h(Native.View, { style: { flexDirection: 'row', gap: 8 } },
				button(state?.replaceMic ? 'Mode: replace mic' : 'Mode: mix with mic', () => run('replaceMic', !state?.replaceMic))),
			h(Native.View, { style: { flexDirection: 'row', gap: 8, alignItems: 'center' } },
				button('−', () => run('volume', volume - 0.25)),
				text(`Volume ${Math.round(volume * 100)}%`, '#ffffff'),
				button('+', () => run('volume', volume + 0.25))),
			h(Native.ScrollView, { style: { maxHeight: 220 }, contentContainerStyle: { gap: 4 } },
				(state?.sounds ?? []).map((name: string) =>
					h(Native.Pressable, {
						key: name,
						onPress: () => run('play', name),
						onLongPress: () => Native.Alert.alert('Delete sound?', name, [
							{ text: 'Cancel', style: 'cancel' },
							{ text: 'Delete', style: 'destructive', onPress: () => run('delete', name) },
						]),
						style: { backgroundColor: state?.playing === name ? '#5865f2' : '#27272a', borderRadius: 6, padding: 8 },
					},
						h(Native.Text, { numberOfLines: 1, style: { color: '#ffffff' } }, name)))),
			state && state.sounds.length === 0 ? text('No sounds yet. Tap Import.') : null,
			problem || state?.playing.startsWith('Error:') ? text(problem || state!.playing, '#f87171') : null,
			text('Unmute to be heard. Hold a sound to delete it.'))
	}

	return function FloatingSoundboard() {
		const [open, setOpen] = React.useState(false)

		// `box-none` lets touches outside the button and panel reach the call screen.
		return h(Native.View, {
			pointerEvents: 'box-none',
			style: { position: 'absolute', right: 16, bottom: 140, alignItems: 'flex-end', gap: 8, zIndex: 1000, elevation: 1000 },
		},
			open ? h(Panel) : null,
			h(Native.Pressable, {
				onPress: () => setOpen((value: boolean) => !value),
				accessibilityRole: 'button',
				accessibilityLabel: 'Vecon Soundboard',
				style: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#5865f2', alignItems: 'center', justifyContent: 'center' },
			},
				h(Native.Text, { style: { fontSize: 22 } }, open ? '✕' : '🔊')))
	}
}
