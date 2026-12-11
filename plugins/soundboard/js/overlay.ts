/** Floating soundboard button and panel drawn over the voice call screen. */

export type SoundboardState = {
	sounds: string[]
	playing: string
	replaceMic: boolean
	volume: number
	recorder: string
}

export type CallNative = (method: string, ...args: unknown[]) => Promise<any>

const PAD_COLORS = ['#b8452f', '#2f6f5e', '#6a44a8', '#2d5f9e', '#8a5a16', '#9c3567']
const MAX_VOLUME = 2

/** The same sound keeps its color when others are added or deleted. */
function padColor(name: string) {
	let hash = 0
	for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
	return PAD_COLORS[hash % PAD_COLORS.length]
}

const displayName = (file: string) => file.replace(/\.[a-z0-9]{2,4}$/i, '')

export function createFloatingSoundboard(React: any, Native: any, call: CallNative, log: (message: string) => void) {
	const h = React.createElement
	const text = (value: string, style: object) => h(Native.Text, { style: { color: '#f2f3f5', ...style } }, value)

	const press = (label: string, onPress: () => void, style: object, ...children: unknown[]) =>
		h(Native.Pressable, {
			onPress,
			accessibilityRole: 'button',
			accessibilityLabel: label,
			style: ({ pressed }: { pressed: boolean }) => [{ alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 }, style],
		}, ...children)

	/** A track that can be tapped or dragged. */
	function VolumeSlider({ value, onChange }: { value: number; onChange: (next: number) => void }) {
		const width = React.useRef(1)
		const [dragged, setDragged] = React.useState(null as number | null)
		const shown = dragged ?? value
		const percent = `${(shown / MAX_VOLUME) * 100}%`
		const at = (event: any) => Math.min(1, Math.max(0, event.nativeEvent.locationX / width.current)) * MAX_VOLUME
		const finish = () => {
			if (dragged !== null) onChange(dragged)
			setDragged(null)
		}

		return h(Native.View, { style: { flexDirection: 'row', alignItems: 'center', gap: 10 } },
			text('Volume', { color: '#b5bac1', fontSize: 12 }),
			h(Native.View, {
				style: { flex: 1, height: 32, justifyContent: 'center' },
				onLayout: (event: any) => { width.current = event.nativeEvent.layout.width },
				onStartShouldSetResponder: () => true,
				onResponderTerminationRequest: () => false,
				onResponderGrant: (event: any) => setDragged(at(event)),
				onResponderMove: (event: any) => setDragged(at(event)),
				onResponderRelease: finish,
				onResponderTerminate: finish,
			},
				// Children ignore touches so that `locationX` is always measured from the track.
				h(Native.View, { pointerEvents: 'none', style: { height: 6, borderRadius: 3, backgroundColor: '#3a3b44' } },
					h(Native.View, { style: { width: percent, height: 6, borderRadius: 3, backgroundColor: '#7983f5' } }),
					h(Native.View, { style: { position: 'absolute', left: percent, marginLeft: -9, top: -6, width: 18, height: 18, borderRadius: 9, backgroundColor: '#ffffff' } }))),
			text(`${Math.round(shown * 100)}%`, { fontSize: 12, width: 38, textAlign: 'right' }))
	}

	function Panel({ width, maxHeight }: { width: number; maxHeight: number }) {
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

		const sounds = state?.sounds ?? []
		const playing = state && sounds.includes(state.playing) ? state.playing : ''
		const error = problem || (state?.playing.startsWith('Error:') ? state.playing : '')
		const padWidth = Math.floor((width - 32 - 20) / 3)

		const mode = (label: string, replace: boolean) => {
			const selected = (state?.replaceMic ?? false) === replace
			return press(label, () => run('replaceMic', replace),
				{ flex: 1, height: 40, borderRadius: 8, backgroundColor: selected ? '#4752c4' : 'transparent' },
				text(label, { color: selected ? '#ffffff' : '#b5bac1', fontSize: 13, fontWeight: '600' }))
		}

		const pad = (name: string) =>
			h(Native.Pressable, {
				key: name,
				onPress: () => run('play', name),
				onLongPress: () => Native.Alert.alert('Delete sound?', displayName(name), [
					{ text: 'Cancel', style: 'cancel' },
					{ text: 'Delete', style: 'destructive', onPress: () => run('delete', name) },
				]),
				accessibilityRole: 'button',
				style: ({ pressed }: { pressed: boolean }) => ({
					width: padWidth,
					height: 82,
					borderRadius: 14,
					padding: 7,
					justifyContent: 'flex-end',
					backgroundColor: padColor(name),
					borderWidth: 3,
					borderColor: playing === name ? '#ffffff' : 'transparent',
					opacity: pressed ? 0.7 : 1,
				}),
			},
				h(Native.Text, { numberOfLines: 2, style: { color: '#ffffff', fontSize: 13, fontWeight: '600' } }, displayName(name)))

		return h(Native.View, {
			style: { position: 'absolute', top: 16, right: 80, width, maxHeight, backgroundColor: '#1e1f24', borderRadius: 20, padding: 16, gap: 12 },
		},
			h(Native.View, { style: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' } },
				text('Soundboard', { fontSize: 18, fontWeight: '700' }),
				press('Import sounds', () => run('import'), { width: 44, height: 44, borderRadius: 12, backgroundColor: '#2e3038' },
					text('+', { fontSize: 24 }))),
			h(Native.View, { style: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 10, backgroundColor: '#111016' } },
				mode('Mix with mic', false),
				mode('Replace mic', true)),
			h(Native.ScrollView, { style: { flexGrow: 0, flexShrink: 1 }, contentContainerStyle: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 } },
				sounds.map(pad)),
			state && sounds.length === 0 ? text('No sounds yet. Tap + to import.', { color: '#b5bac1', fontSize: 13 }) : null,
			error ? h(Native.Text, { numberOfLines: 4, selectable: true, style: { color: '#ff8a8f', fontSize: 12 } }, error) : null,
			h(Native.View, { style: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#111016', borderRadius: 12, padding: 8, paddingLeft: 14 } },
				h(Native.View, { style: { flex: 1 } },
					text(playing ? 'Now playing' : 'Unmute to be heard', { color: '#b5bac1', fontSize: 11 }),
					h(Native.Text, { numberOfLines: 1, style: { color: '#f2f3f5', fontSize: 14, fontWeight: '600' } },
						playing ? displayName(playing) : 'Nothing playing')),
				press('Stop', () => run('stop'), { height: 44, paddingHorizontal: 18, borderRadius: 10, backgroundColor: playing ? '#c4343a' : '#2e3038' },
					text('■ Stop', { fontWeight: '600' }))),
			h(VolumeSlider, { value: state?.volume ?? 1, onChange: (next: number) => run('volume', next) }))
	}

	return function FloatingSoundboard() {
		const [open, setOpen] = React.useState(false)
		const screen = Native.useWindowDimensions()

		// `box-none` lets touches outside the button and panel reach the call screen.
		return h(Native.View, {
			pointerEvents: 'box-none',
			style: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 1000, elevation: 1000 },
		},
			open ? h(Panel, { width: Math.min(372, screen.width - 96), maxHeight: screen.height - 48 }) : null,
			press('Vecon Soundboard', () => setOpen((value: boolean) => !value),
				{ position: 'absolute', right: 16, bottom: 140, width: 52, height: 52, borderRadius: 26, backgroundColor: '#5865f2' },
				text(open ? '✕' : '🔊', { fontSize: 22 })))
	}
}
