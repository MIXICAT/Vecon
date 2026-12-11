/** Floating soundboard button and panel drawn over the voice call screen. */

export type SoundboardState = {
	sounds: string[]
	icons: Record<string, string>
	buttonIcon: string | null
	progress: number
	playing: string
	replaceMic: boolean
	volume: number
	hearSelf: boolean
	myVolume: number
	queue: string[]
	categories: string[]
	favorites: string[]
	soundCategories: Record<string, string>
}

export type CallNative = (method: string, ...args: unknown[]) => Promise<any>

const ACCENT = '#8b7bff'
const GLOW = '#5ef2d6'
const PAD_COLORS = ['#c2412d', '#12806a', '#7442c8', '#2364b8', '#a8650c', '#b52f6d']
const MAX_VOLUME = 2
const POLL_MS = 300

/** The same sound keeps its color when others are added or deleted. */
function padColor(name: string) {
	let hash = 0
	for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
	return PAD_COLORS[hash % PAD_COLORS.length]
}

/** Drops the file type and the random ID that download sites add, such as `_H3TDo14`. */
function displayName(file: string) {
	const base = file.replace(/\.[a-z0-9]{2,4}$/i, '')
	const trimmed = base.replace(/_(?=[A-Za-z0-9]*[A-Z0-9])[A-Za-z0-9]{7}$/, '')
	return trimmed.replace(/[-_]+/g, ' ').trim() || base
}

export function createSoundboard(React: any, Native: any, call: CallNative) {
	const h = React.createElement
	const { Animated } = Native

	const text = (value: string, style: object, props: object = {}) =>
		h(Native.Text, { ...props, style: { color: '#f4f3ff', ...style } }, value)

	/** A button that shrinks a little while held. */
	function Springy({ label, onPress, onLongPress, style, outer, children }: any) {
		const scale = React.useRef(new Animated.Value(1)).current
		const to = (value: number) => Animated.spring(scale, { toValue: value, useNativeDriver: true, speed: 40, bounciness: 9 }).start()

		return h(Animated.View, { style: [outer, { transform: [{ scale }] }] },
			h(Native.Pressable, {
				onPress,
				onLongPress,
				onPressIn: () => to(0.92),
				onPressOut: () => to(1),
				accessibilityRole: 'button',
				accessibilityLabel: label,
				style: [{ alignItems: 'center', justifyContent: 'center' }, style],
			}, children))
	}

	/** A value that swings between 0 and 1 for as long as `active` is true. */
	function useLoop(active: boolean, duration: number) {
		const value = React.useRef(new Animated.Value(0)).current
		React.useEffect(() => {
			if (!active) {
				value.setValue(0)
				return
			}
			const step = (toValue: number) => Animated.timing(value, { toValue, duration, useNativeDriver: true })
			const loop = Animated.loop(Animated.sequence([step(1), step(0)]))
			loop.start()
			return () => loop.stop()
		}, [active])
		return value
	}

	function Bar({ active, duration }: { active: boolean; duration: number }) {
		const value = useLoop(active, duration)
		return h(Animated.View, {
			style: {
				width: 4,
				height: 24,
				borderRadius: 2,
				backgroundColor: active ? GLOW : '#4a4768',
				transform: [{ scaleY: value.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }) }],
			},
		})
	}

	function Pad({ name, icon, width, playing, progress, favorite, queuedAt, onPress, onLongPress }: any) {
		const pulse = useLoop(playing, 420)
		const title = displayName(name)

		return h(Animated.View, { style: { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }] } },
			h(Springy, {
				label: title,
				onPress,
				onLongPress,
				style: {
					width,
					height: 92,
					borderRadius: 18,
					overflow: 'hidden',
					backgroundColor: padColor(name),
					borderWidth: 2,
					borderColor: playing ? GLOW : 'rgba(255,255,255,0.16)',
				},
			},
				icon
					? h(Native.Image, { source: { uri: icon }, resizeMode: 'cover', resizeMethod: 'resize', style: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } })
					: text(title.charAt(0).toUpperCase(), { position: 'absolute', top: -8, right: 6, fontSize: 58, fontWeight: '900', color: 'rgba(255,255,255,0.22)' }),
				h(Native.View, { style: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 8, paddingVertical: 6, backgroundColor: 'rgba(8,7,16,0.62)' } },
					text(title, { fontSize: 12, fontWeight: '700' }, { numberOfLines: 2 })),
				favorite ? text('★', { position: 'absolute', top: 3, left: 8, fontSize: 18, color: '#ffd54a', textShadowColor: '#000000', textShadowRadius: 4 }) : null,
				queuedAt
					? h(Native.View, { style: { position: 'absolute', top: 5, right: 5, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: GLOW } },
						text(String(queuedAt), { color: '#0d0c15', fontSize: 11, fontWeight: '900' }))
					: null,
				playing
					? h(Native.View, { style: { position: 'absolute', left: 0, bottom: 0, height: 4, width: `${progress * 100}%`, backgroundColor: GLOW } })
					: null))
	}

	/** A track that can be tapped or dragged. */
	function VolumeSlider({ value, onChange, label = 'VOL', max = MAX_VOLUME }: { value: number; onChange: (next: number) => void; label?: string; max?: number }) {
		const width = React.useRef(1)
		const [dragged, setDragged] = React.useState(null as number | null)
		const shown = dragged ?? value
		const percent = `${(shown / max) * 100}%`
		const at = (event: any) => Math.min(1, Math.max(0, event.nativeEvent.locationX / width.current)) * max
		const finish = () => {
			if (dragged !== null) onChange(dragged)
			setDragged(null)
		}

		return h(Native.View, { style: { flexDirection: 'row', alignItems: 'center', gap: 12 } },
			text(label, { color: '#9b97c0', fontSize: 11, fontWeight: '800', letterSpacing: 1 }),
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
				h(Native.View, { pointerEvents: 'none', style: { height: 8, borderRadius: 4, backgroundColor: '#2b2940' } },
					h(Native.View, { style: { width: percent, height: 8, borderRadius: 4, backgroundColor: ACCENT } }),
					h(Native.View, { style: { position: 'absolute', left: percent, marginLeft: -10, top: -6, width: 20, height: 20, borderRadius: 10, backgroundColor: '#ffffff', borderWidth: 4, borderColor: ACCENT } }))),
			text(`${Math.round(shown * 100)}%`, { fontSize: 12, fontWeight: '700', width: 40, textAlign: 'right' }))
	}

	function Chip({ label, selected, onPress, onLongPress }: any) {
		return h(Springy, {
			label,
			onPress,
			onLongPress,
			style: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: selected ? '#f4f3ff' : '#242236' },
		}, text(label, { color: selected ? '#14131f' : '#f4f3ff', fontSize: 12, fontWeight: '700' }))
	}

	const action = (label: string, color: string, onPress: () => void) =>
		h(Springy, { label, onPress, outer: { flex: 1 }, style: { height: 42, borderRadius: 12, backgroundColor: color } },
			text(label, { fontSize: 12, fontWeight: '700' }))

	const input = (value: string, placeholder: string, onChangeText: (next: string) => void, onSubmitEditing?: () => void) =>
		h(Native.TextInput, {
			value,
			placeholder,
			onChangeText,
			onSubmitEditing,
			placeholderTextColor: '#706c92',
			returnKeyType: 'done',
			// Keeps the keyboard from taking over the whole screen in landscape.
			disableFullscreenUI: true,
			style: { height: 42, paddingHorizontal: 14, paddingVertical: 0, borderRadius: 12, backgroundColor: '#0d0c15', color: '#f4f3ff', fontSize: 14 },
		})

	/** Options for one sound, or for the round button when `target` is empty. */
	function Editor({ target, state, run, onDone }: any) {
		const [newCategory, setNewCategory] = React.useState('')
		const icon = target === '' ? state.buttonIcon : state.icons?.[target]
		const favorite = state.favorites.includes(target)
		const current = state.soundCategories?.[target] ?? ''

		const create = async () => {
			const name = newCategory.trim().slice(0, 20)
			if (!name) return
			setNewCategory('')
			await run('addCategory', name)
			await run('setCategory', target, name)
		}

		return h(Native.ScrollView, { style: { flexGrow: 0, flexShrink: 1 }, keyboardShouldPersistTaps: 'handled', contentContainerStyle: { gap: 10 } },
			text(target === '' ? 'Round button image' : displayName(target), { fontSize: 15, fontWeight: '800' }, { numberOfLines: 1 }),
			h(Native.View, { style: { flexDirection: 'row', gap: 6 } },
				action('Set image', ACCENT, () => run('setIcon', target)),
				icon ? action('No image', '#2b2940', () => run('removeIcon', target)) : null,
				action('Done', '#2b2940', onDone)),
			target === ''
				? null
				: h(Native.View, { style: { gap: 10 } },
					h(Native.View, { style: { flexDirection: 'row', gap: 6 } },
						action(favorite ? '★ Favorite' : '☆ Add favorite', favorite ? '#8a6a0a' : '#2b2940', () => run('favorite', target, !favorite)),
						action('Delete', '#b4303a', () => Native.Alert.alert('Delete sound?', displayName(target), [
							{ text: 'Cancel', style: 'cancel' },
							{ text: 'Delete', style: 'destructive', onPress: () => run('delete', target) },
						]))),
					text('CATEGORY', { color: '#9b97c0', fontSize: 11, fontWeight: '800', letterSpacing: 1 }),
					h(Native.View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 } },
						h(Chip, { label: 'None', selected: current === '', onPress: () => run('setCategory', target, '') }),
						state.categories.map((name: string) =>
							h(Chip, { key: name, label: name, selected: current === name, onPress: () => run('setCategory', target, name) }))),
					input(newCategory, 'New category, then press Done', setNewCategory, create)))
	}

	function Panel({ width, maxHeight, state, problem, run, queueMode, setQueueMode }: any) {
		/** The sound being edited, an empty string for the round button, or null. */
		const [editing, setEditing] = React.useState(null as string | null)
		const [query, setQuery] = React.useState(null as string | null)
		/** 'all', 'favorites', or a category prefixed with 'c:' so the two cannot clash. */
		const [tab, setTab] = React.useState('all')
		const enter = React.useRef(new Animated.Value(0)).current
		React.useEffect(() => {
			Animated.spring(enter, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 7 }).start()
		}, [])

		const sounds: string[] = state?.sounds ?? []
		const categories: string[] = state?.categories ?? []
		const queue: string[] = state?.queue ?? []
		const playing: string = state && sounds.includes(state.playing) ? state.playing : ''
		const error: string = problem || (state?.playing.startsWith('Error:') ? state.playing : '')
		const padWidth = Math.floor((width - 36 - 20) / 3)
		const target = state && editing !== null && (editing === '' || sounds.includes(editing)) ? editing : null
		const activeTab = tab.startsWith('c:') && !categories.includes(tab.slice(2)) ? 'all' : tab
		const search = (query ?? '').trim().toLowerCase()
		const shown = sounds.filter(name => {
			if (activeTab === 'favorites' && !state.favorites.includes(name)) return false
			if (activeTab.startsWith('c:') && state.soundCategories?.[name] !== activeTab.slice(2)) return false
			return !search || displayName(name).toLowerCase().includes(search) || name.toLowerCase().includes(search)
		})

		const mode = (label: string, replace: boolean) => {
			const selected = (state?.replaceMic ?? false) === replace
			return h(Springy, {
				label,
				onPress: () => run('replaceMic', replace),
				outer: { flex: 1 },
				style: { height: 36, borderRadius: 18, backgroundColor: selected ? ACCENT : 'transparent' },
			}, text(label, { color: selected ? '#ffffff' : '#9b97c0', fontSize: 13, fontWeight: '700' }))
		}

		const round = (label: string, active: boolean, onPress: () => void, child: unknown) =>
			h(Springy, {
				label,
				onPress,
				style: { width: 40, height: 40, borderRadius: 20, overflow: 'hidden', backgroundColor: active ? ACCENT : '#242236', borderWidth: 1, borderColor: '#413d63' },
			}, child)

		const nowPlaying = () =>
			h(Native.View, { style: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, paddingLeft: 12, borderRadius: 14, backgroundColor: '#0d0c15' } },
				h(Native.View, { style: { flexDirection: 'row', alignItems: 'center', gap: 3 } },
					[260, 380, 220, 330].map(duration => h(Bar, { key: duration, active: !!playing, duration }))),
				h(Native.View, { style: { flex: 1 } },
					text(playing ? 'NOW PLAYING' : 'READY', { color: playing ? GLOW : '#9b97c0', fontSize: 10, fontWeight: '800', letterSpacing: 1 }),
					text(playing ? displayName(playing) : 'Unmute to be heard', { fontSize: 13, fontWeight: '700' }, { numberOfLines: 1 }),
					queue.length
						? text(`Next: ${displayName(queue[0])}${queue.length > 1 ? ` +${queue.length - 1}` : ''}`, { color: '#9b97c0', fontSize: 11 }, { numberOfLines: 1 })
						: null),
				h(Chip, { label: 'Queue', selected: queueMode, onPress: () => setQueueMode(!queueMode) }),
				queue.length
					? round('Skip', false, () => run('skip'), text('⏭', { fontSize: 16 }))
					: null,
				h(Springy, {
					label: 'Stop',
					onPress: () => run('stop'),
					style: { width: 44, height: 44, borderRadius: 22, backgroundColor: playing ? '#e0404c' : '#2b2940' },
				}, h(Native.View, { style: { width: 14, height: 14, borderRadius: 3, backgroundColor: '#ffffff' } })))

		const tabs = () =>
			h(Native.ScrollView, { horizontal: true, showsHorizontalScrollIndicator: false, style: { flexGrow: 0, flexShrink: 0 }, contentContainerStyle: { gap: 6 } },
				h(Chip, { label: 'All', selected: activeTab === 'all', onPress: () => setTab('all') }),
				h(Chip, { label: '★ Favorites', selected: activeTab === 'favorites', onPress: () => setTab('favorites') }),
				categories.map(name =>
					h(Chip, {
						key: name,
						label: name,
						selected: activeTab === `c:${name}`,
						onPress: () => setTab(`c:${name}`),
						onLongPress: () => Native.Alert.alert('Delete category?', `${name}. Its sounds are kept.`, [
							{ text: 'Cancel', style: 'cancel' },
							{ text: 'Delete', style: 'destructive', onPress: () => run('removeCategory', name) },
						]),
					})))

		const empty = () => {
			if (!state || shown.length) return null
			const message = sounds.length === 0
				? 'No sounds yet. Tap + to import.'
				: search ? 'No sound matches that search.'
					: activeTab === 'favorites' ? 'No favorites yet. Hold a pad to add one.'
						: 'Nothing here yet. Hold a pad to set its category.'
			return text(message, { color: '#9b97c0', fontSize: 13 })
		}

		const browse = () => [
			query === null ? null : h(Native.View, { key: 'search' }, input(query, 'Search sounds', setQuery)),
			h(Native.View, { key: 'tabs' }, tabs()),
			h(Native.View, { key: 'mode', style: { flexDirection: 'row', gap: 4, padding: 3, borderRadius: 22, backgroundColor: '#0d0c15' } },
				mode('Mix with mic', false),
				mode('Replace mic', true)),
			h(Native.ScrollView, { key: 'pads', style: { flexGrow: 0, flexShrink: 1 }, keyboardShouldPersistTaps: 'handled', contentContainerStyle: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 3 } },
				shown.map(name =>
					h(Pad, {
						key: name,
						name,
						icon: state?.icons?.[name],
						width: padWidth - 2,
						playing: playing === name,
						progress: state?.progress ?? 0,
						favorite: state?.favorites.includes(name),
						queuedAt: queue.indexOf(name) + 1,
						onPress: () => run(queueMode ? 'enqueue' : 'play', name),
						onLongPress: () => setEditing(name),
					}))),
			h(Native.View, { key: 'empty' }, empty()),
			h(Native.View, { key: 'now' }, nowPlaying()),
			h(VolumeSlider, { key: 'volume', value: state?.volume ?? 1, onChange: (next: number) => run('volume', next) }),
		]

		return h(Animated.View, {
			style: {
				position: 'absolute',
				top: 12,
				right: 80,
				width,
				maxHeight,
				padding: 16,
				gap: 8,
				borderRadius: 26,
				backgroundColor: 'rgba(22,20,34,0.97)',
				borderWidth: 2,
				borderColor: playing ? GLOW : '#4b4480',
				elevation: 24,
				opacity: enter,
				transform: [
					{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [48, 0] }) },
					{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) },
				],
			},
		},
			h(Native.View, { style: { flexDirection: 'row', alignItems: 'center', gap: 6 } },
				h(Native.View, { style: { flex: 1 } },
					text('SOUNDBOARD', { fontSize: 16, fontWeight: '900', letterSpacing: 1.5 }, { numberOfLines: 1 }),
					text(`VECON · ${sounds.length} ${sounds.length === 1 ? 'sound' : 'sounds'}`, { color: ACCENT, fontSize: 11, fontWeight: '700' })),
				round('Search', query !== null, () => {
					setEditing(null)
					setQuery(query === null ? '' : null)
				}, text('🔍', { fontSize: 16 })),
				round(state?.hearSelf ? 'Stop hearing sounds yourself' : 'Hear sounds yourself', !!state?.hearSelf,
					() => run('hearSelf', !state?.hearSelf), text('🎧', { fontSize: 16, opacity: state?.hearSelf ? 1 : 0.45 })),
				round('Change button image', false, () => setEditing(''), state?.buttonIcon
					? h(Native.Image, { source: { uri: state.buttonIcon }, resizeMethod: 'resize', style: { width: 38, height: 38 } })
					: text('🎨', { fontSize: 16 })),
				round('Import sounds', false, () => run('import'), text('+', { fontSize: 24 }))),
			error ? text(error, { color: '#ff8a8f', fontSize: 12 }, { numberOfLines: 3, selectable: true }) : null,
			target === null ? browse() : h(Editor, { key: target, target, state, run, onDone: () => setEditing(null) }))
	}

	/** Native state, read once and then repeatedly while `live`. */
	function useSoundboard(live: boolean, interval: number) {
		const [state, setState] = React.useState(null as SoundboardState | null)
		const [problem, setProblem] = React.useState('')

		const refresh = async () => setState(await call('state'))

		const run = async (method: string, ...args: unknown[]) => {
			try {
				setProblem('')
				await call(method, ...args)
				await refresh()
			} catch (error) {
				setProblem(String(error))
			}
		}

		React.useEffect(() => {
			const safely = () => refresh().catch((error: unknown) => setProblem(String(error)))
			safely()
			if (!live) return
			const timer = setInterval(safely, interval)
			return () => clearInterval(timer)
		}, [live])

		return { state, problem, run }
	}

	function FloatingSoundboard() {
		const [open, setOpen] = React.useState(false)
		const [queueMode, setQueueMode] = React.useState(false)
		const screen = Native.useWindowDimensions()
		const { state, problem, run } = useSoundboard(open, POLL_MS)

		const image = state?.buttonIcon

		// `box-none` lets touches outside the button and panel reach the call screen.
		return h(Native.View, {
			pointerEvents: 'box-none',
			style: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 1000, elevation: 1000 },
		},
			open ? h(Panel, { width: Math.min(380, screen.width - 96), maxHeight: screen.height - 32, state, problem, run, queueMode, setQueueMode }) : null,
			h(Springy, {
				label: 'Vecon Soundboard',
				onPress: () => setOpen((value: boolean) => !value),
				outer: { position: 'absolute', right: 14, bottom: 138 },
				style: { width: 56, height: 56, borderRadius: 28, overflow: 'hidden', backgroundColor: ACCENT, borderWidth: 3, borderColor: open ? GLOW : '#c9c1ff', elevation: 12 },
			},
				image && !open
					? h(Native.Image, { source: { uri: image }, resizeMethod: 'resize', style: { width: 56, height: 56 } })
					: text(open ? '✕' : '🔊', { fontSize: 22 })))
	}

	function Settings() {
		const { state, problem, run } = useSoundboard(true, 1000)

		const card = (title: string, ...children: unknown[]) =>
			h(Native.View, { style: { gap: 12, padding: 16, borderRadius: 18, backgroundColor: '#161422', borderWidth: 1, borderColor: '#35305c' } },
				text(title, { color: ACCENT, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 }),
				...children)

		const toggle = (title: string, hint: string, value: boolean, method: string) =>
			h(Native.View, { style: { flexDirection: 'row', alignItems: 'center', gap: 12 } },
				h(Native.View, { style: { flex: 1 } },
					text(title, { fontSize: 15, fontWeight: '700' }),
					text(hint, { color: '#9b97c0', fontSize: 12 })),
				h(Native.Switch, {
					value,
					accessibilityLabel: title,
					onValueChange: (next: boolean) => run(method, next),
					trackColor: { false: '#2b2940', true: ACCENT },
					thumbColor: '#ffffff',
				}))

		const button = (label: string, color: string, onPress: () => void) =>
			h(Springy, { label, onPress, outer: { flex: 1 }, style: { height: 44, borderRadius: 12, backgroundColor: color } },
				text(label, { fontSize: 13, fontWeight: '700' }))

		if (!state) return h(Native.View, { style: { padding: 16 } }, text(problem || 'Loading...', { color: '#9b97c0' }))
		const count = state.sounds.length

		return h(Native.ScrollView, { contentContainerStyle: { padding: 16, gap: 14 } },
			card('WHAT OTHERS HEAR',
				toggle('Replace microphone', 'Off mixes sounds with your voice', state.replaceMic, 'replaceMic'),
				h(VolumeSlider, { label: 'SOUND', value: state.volume, onChange: (next: number) => run('volume', next) })),
			card('WHAT YOU HEAR',
				toggle('Hear sounds yourself', 'Use headphones if others hear an echo', state.hearSelf, 'hearSelf'),
				state.hearSelf
					? h(VolumeSlider, { label: 'YOU', max: 1, value: state.myVolume, onChange: (next: number) => run('myVolume', next) })
					: null),
			card('ROUND BUTTON',
				h(Native.View, { style: { flexDirection: 'row', alignItems: 'center', gap: 10 } },
					state.buttonIcon
						? h(Native.Image, { source: { uri: state.buttonIcon }, resizeMethod: 'resize', style: { width: 48, height: 48, borderRadius: 24 } })
						: null,
					button('Set image', ACCENT, () => run('setIcon', '')),
					state.buttonIcon ? button('Remove image', '#2b2940', () => run('removeIcon', '')) : null)),
			card('SOUNDS',
				text(`${count} ${count === 1 ? 'sound' : 'sounds'} saved`, { fontSize: 14 }),
				h(Native.View, { style: { flexDirection: 'row' } }, button('Import sounds', ACCENT, () => run('import')))),
			problem ? text(problem, { color: '#ff8a8f', fontSize: 12 }, { selectable: true }) : null)
	}

	return { FloatingSoundboard, Settings }
}
