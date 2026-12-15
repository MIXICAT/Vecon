/** Floating soundboard button and panel drawn over the voice call screen. */

export type SoundboardState = {
	sounds: string[]
	icons: Record<string, string>
	buttonIcon: string | null
	progress: number
	playing: string
	replaceMic: boolean
	soundboardOnly: boolean
	volume: number
	hearSelf: boolean
	myVolume: number
	queue: string[]
	categories: string[]
	favorites: string[]
	soundCategories: Record<string, string>
}

export type CallNative = (method: string, ...args: unknown[]) => Promise<any>

const SHEET = '#1a1925'
const CARD = '#23222f'
const PRESSED = '#2c2b3b'
const DIVIDER = '#2f2e3e'
const TEXT = '#f4f3ff'
const MUTED = '#a3a1b8'
const TEAL = '#2e86a8'
const GLOW = '#5ec8e8'
const PINK = '#f2658b'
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
		h(Native.Text, { ...props, style: { color: TEXT, ...style } }, value)

	/** A button that shrinks a little while held. */
	function Springy({ label, onPress, onLongPress, style, outer, children }: any) {
		const scale = React.useRef(new Animated.Value(1)).current
		const to = (value: number) => Animated.spring(scale, { toValue: value, useNativeDriver: true, speed: 40, bounciness: 9 }).start()

		return h(Animated.View, { style: [outer, { transform: [{ scale }] }] },
			h(Native.Pressable, {
				onPress,
				onLongPress,
				onPressIn: () => to(0.94),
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
				width: 3,
				height: 18,
				borderRadius: 2,
				backgroundColor: active ? GLOW : '#4a495f',
				transform: [{ scaleY: value.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }) }],
			},
		})
	}

	const bars = (active: boolean) =>
		h(Native.View, { style: { flexDirection: 'row', alignItems: 'center', gap: 2 } },
			[260, 380, 220].map(duration => h(Bar, { key: duration, active, duration })))

	/** A heading above a group, like "Voice & Video Settings". */
	const section = (title: string) =>
		text(title, { color: MUTED, fontSize: 13, fontWeight: '600', marginTop: 16, marginBottom: 8, marginLeft: 4 })

	/** A rounded card that holds rows. */
	const group = (...children: unknown[]) =>
		h(Native.View, { style: { backgroundColor: CARD, borderRadius: 16, overflow: 'hidden' } }, ...children)

	const chevron = text('›', { color: MUTED, fontSize: 24 })

	/** One row in a group: an optional left icon, a title with a hint, and optional controls on the right. */
	function Row({ title, subtitle, left, right, onPress, onLongPress, last, danger, progress }: any) {
		const style = {
			flexDirection: 'row',
			alignItems: 'center',
			gap: 14,
			paddingHorizontal: 16,
			paddingVertical: 11,
			minHeight: 56,
			borderBottomWidth: last ? 0 : 1,
			borderBottomColor: DIVIDER,
		}
		const content = [
			left ? h(Native.View, { key: 'left' }, left) : null,
			h(Native.View, { key: 'text', style: { flex: 1 } },
				text(title, { fontSize: 15, fontWeight: '600', color: danger ? PINK : TEXT }, { numberOfLines: 1 }),
				subtitle ? text(subtitle, { color: MUTED, fontSize: 12, marginTop: 2 }, { numberOfLines: 1 }) : null),
			right ? h(Native.View, { key: 'right', style: { flexDirection: 'row', alignItems: 'center', gap: 8 } }, right) : null,
			progress !== undefined
				? h(Native.View, { key: 'progress', style: { position: 'absolute', left: 0, bottom: 0, height: 3, width: `${progress * 100}%`, backgroundColor: GLOW } })
				: null,
		]
		if (!onPress && !onLongPress) return h(Native.View, { style }, ...content)
		return h(Native.Pressable, {
			onPress,
			onLongPress,
			accessibilityRole: 'button',
			accessibilityLabel: title,
			style: ({ pressed }: any) => [style, { backgroundColor: pressed ? PRESSED : 'transparent' }],
		}, ...content)
	}

	const toggle = (value: boolean, label: string, onChange: (next: boolean) => void) =>
		h(Native.Switch, {
			value,
			accessibilityLabel: label,
			onValueChange: onChange,
			trackColor: { false: '#3a3950', true: TEAL },
			thumbColor: '#ffffff',
		})

	/** The picture for a sound, or its first letter on its own color. */
	const thumb = (name: string, icon?: string) =>
		h(Native.View, { style: { width: 40, height: 40, borderRadius: 12, overflow: 'hidden', backgroundColor: padColor(name), alignItems: 'center', justifyContent: 'center' } },
			icon
				? h(Native.Image, { source: { uri: icon }, resizeMode: 'cover', resizeMethod: 'resize', style: { width: 40, height: 40 } })
				: text(displayName(name).charAt(0).toUpperCase(), { fontSize: 18, fontWeight: '800' }))

	/** A track that can be tapped or dragged. */
	function VolumeSlider({ value, onChange, label = '🔊', max = MAX_VOLUME }: { value: number; onChange: (next: number) => void; label?: string; max?: number }) {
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
			text(label, { color: MUTED, fontSize: 13, fontWeight: '700' }),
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
				h(Native.View, { pointerEvents: 'none', style: { height: 6, borderRadius: 3, backgroundColor: '#3a3950' } },
					h(Native.View, { style: { width: percent, height: 6, borderRadius: 3, backgroundColor: TEAL } }),
					h(Native.View, { style: { position: 'absolute', left: percent, marginLeft: -10, top: -7, width: 20, height: 20, borderRadius: 10, backgroundColor: '#ffffff', elevation: 3 } }))),
			text(`${Math.round(shown * 100)}%`, { fontSize: 12, fontWeight: '700', width: 40, textAlign: 'right' }))
	}

	function Chip({ label, selected, onPress, onLongPress }: any) {
		return h(Springy, {
			label,
			onPress,
			onLongPress,
			style: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: selected ? TEAL : CARD },
		}, text(label, { color: selected ? '#ffffff' : MUTED, fontSize: 13, fontWeight: '600' }))
	}

	const input = (value: string, placeholder: string, onChangeText: (next: string) => void, onSubmitEditing?: () => void) =>
		h(Native.TextInput, {
			value,
			placeholder,
			onChangeText,
			onSubmitEditing,
			placeholderTextColor: '#7a7892',
			returnKeyType: 'done',
			// Keeps the keyboard from taking over the whole screen in landscape.
			disableFullscreenUI: true,
			style: { height: 42, paddingHorizontal: 14, paddingVertical: 0, borderRadius: 12, backgroundColor: SHEET, color: TEXT, fontSize: 14 },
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

		const check = (selected: boolean) => (selected ? text('✓', { color: GLOW, fontSize: 18, fontWeight: '800' }) : null)

		return h(Native.View, null,
			group(h(Row, {
				title: target === '' ? 'Round button' : displayName(target),
				subtitle: target === '' ? 'Image on the floating button' : 'Edit sound',
				left: target === '' ? null : thumb(target, icon),
				right: text('Done', { color: GLOW, fontSize: 14, fontWeight: '700' }),
				onPress: onDone,
				last: true,
			})),
			section('Image'),
			group(
				h(Row, { title: 'Set image', right: chevron, onPress: () => run('setIcon', target), last: !icon }),
				icon ? h(Row, { title: 'Remove image', right: chevron, onPress: () => run('removeIcon', target), last: true }) : null),
			target === ''
				? null
				: h(Native.View, null,
					section('Sound'),
					group(
						h(Row, {
							title: 'Favorite',
							subtitle: 'Shows in the Favorites tab',
							right: toggle(favorite, 'Favorite', (next: boolean) => run('favorite', target, next)),
						}),
						h(Row, {
							title: 'Delete sound',
							danger: true,
							last: true,
							onPress: () => Native.Alert.alert('Delete sound?', displayName(target), [
								{ text: 'Cancel', style: 'cancel' },
								{ text: 'Delete', style: 'destructive', onPress: () => run('delete', target) },
							]),
						})),
					section('Category'),
					group(
						h(Row, { title: 'None', right: check(current === ''), onPress: () => run('setCategory', target, '') }),
						state.categories.map((name: string) =>
							h(Row, { key: name, title: name, right: check(current === name), onPress: () => run('setCategory', target, name) })),
						h(Native.View, { style: { padding: 10 } }, input(newCategory, 'New category, then press Done', setNewCategory, create)))))
	}

	function Panel({ width, maxHeight, state, problem, run, queueMode, setQueueMode }: any) {
		/** The sound being edited, an empty string for the round button, or null. */
		const [editing, setEditing] = React.useState(null as string | null)
		const [query, setQuery] = React.useState(null as string | null)
		/** 'all', 'favorites', or a category prefixed with 'c:' so the two cannot clash. */
		const [tab, setTab] = React.useState('all')
		const enter = React.useRef(new Animated.Value(0)).current
		React.useEffect(() => {
			Animated.spring(enter, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 5 }).start()
		}, [])

		const sounds: string[] = state?.sounds ?? []
		const categories: string[] = state?.categories ?? []
		const queue: string[] = state?.queue ?? []
		const playing: string = state && sounds.includes(state.playing) ? state.playing : ''
		const error: string = problem || (state?.playing.startsWith('Error:') ? state.playing : '')
		const target = state && editing !== null && (editing === '' || sounds.includes(editing)) ? editing : null
		const activeTab = tab.startsWith('c:') && !categories.includes(tab.slice(2)) ? 'all' : tab
		const search = (query ?? '').trim().toLowerCase()
		const shown = sounds.filter(name => {
			if (activeTab === 'favorites' && !state.favorites.includes(name)) return false
			if (activeTab.startsWith('c:') && state.soundCategories?.[name] !== activeTab.slice(2)) return false
			return !search || displayName(name).toLowerCase().includes(search) || name.toLowerCase().includes(search)
		})

		const round = (label: string, active: boolean, onPress: () => void, child: unknown) =>
			h(Springy, {
				label,
				onPress,
				style: { width: 42, height: 42, borderRadius: 21, overflow: 'hidden', backgroundColor: active ? TEAL : CARD },
			}, child)

		const nowPlaying = () =>
			group(h(Row, {
				title: playing ? displayName(playing) : 'Nothing playing',
				subtitle: queue.length
					? `Next: ${displayName(queue[0])}${queue.length > 1 ? ` +${queue.length - 1}` : ''}`
					: playing ? 'Now playing' : 'Unmute to be heard',
				left: bars(!!playing),
				right: [
					queue.length ? h(Native.View, { key: 'skip' }, round('Skip', false, () => run('skip'), text('⏭', { fontSize: 16 }))) : null,
					h(Springy, {
						key: 'stop',
						label: 'Stop',
						onPress: () => run('stop'),
						style: { width: 42, height: 42, borderRadius: 21, backgroundColor: playing ? PINK : '#34334a' },
					}, h(Native.View, { style: { width: 14, height: 14, borderRadius: 3, backgroundColor: '#ffffff' } })),
				],
				progress: playing ? state?.progress ?? 0 : undefined,
				last: true,
			}))

		const tabs = () =>
			h(Native.ScrollView, { horizontal: true, showsHorizontalScrollIndicator: false, style: { flexGrow: 0, flexShrink: 0 }, contentContainerStyle: { gap: 8 } },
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

		const soundList = () => {
			if (!state) return null
			if (!shown.length) {
				const message = sounds.length === 0
					? 'No sounds yet. Tap + to import.'
					: search ? 'No sound matches that search.'
						: activeTab === 'favorites' ? 'No favorites yet. Hold a sound to add one.'
							: 'Nothing here yet. Hold a sound to set its category.'
				return group(h(Row, { title: message, last: true }))
			}
			return group(shown.map((name, index) => {
				const isPlaying = playing === name
				const queuedAt = queue.indexOf(name) + 1
				const category = state.soundCategories?.[name]
				return h(Row, {
					key: name,
					title: displayName(name),
					subtitle: isPlaying ? 'Playing' : category || (queueMode ? 'Tap to queue' : undefined),
					left: thumb(name, state.icons?.[name]),
					right: [
						state.favorites.includes(name) ? text('★', { key: 'fav', color: '#ffd54a', fontSize: 16 }) : null,
						isPlaying ? h(Native.View, { key: 'bars' }, bars(true)) : null,
						queuedAt
							? h(Native.View, { key: 'queued', style: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: TEAL } },
								text(String(queuedAt), { fontSize: 12, fontWeight: '800' }))
							: null,
					],
					progress: isPlaying ? state.progress ?? 0 : undefined,
					last: index === shown.length - 1,
					onPress: () => run(queueMode ? 'enqueue' : 'play', name),
					onLongPress: () => setEditing(name),
				})
			}))
		}

		const browse = () => h(Native.View, null,
			query === null ? null : h(Native.View, { style: { marginBottom: 8 } }, input(query, 'Search sounds', setQuery)),
			nowPlaying(),
			section('Sounds'),
			h(Native.View, { style: { marginBottom: 10 } }, tabs()),
			soundList(),
			section('Voice Settings'),
			group(
				h(Row, {
					title: 'Soundboard Only',
					subtitle: 'Your voice is never sent, only sounds',
					right: toggle(state?.soundboardOnly ?? false, 'Soundboard only', (next: boolean) => run('soundboardOnly', next)),
				}),
				state?.soundboardOnly
					? null
					: h(Row, {
						title: 'Replace Mic',
						subtitle: 'Mutes your voice only while a sound plays',
						right: toggle(state?.replaceMic ?? false, 'Replace mic', (next: boolean) => run('replaceMic', next)),
					}),
				h(Row, {
					title: 'Queue Sounds',
					subtitle: 'Tap a sound to add it to a queue',
					right: toggle(queueMode, 'Queue sounds', setQueueMode),
				}),
				h(Native.View, { style: { paddingHorizontal: 16, paddingVertical: 8 } },
					h(VolumeSlider, { value: state?.volume ?? 1, onChange: (next: number) => run('volume', next) }))))

		return h(Animated.View, {
			style: {
				position: 'absolute',
				top: 12,
				right: 80,
				width,
				maxHeight,
				paddingTop: 8,
				paddingHorizontal: 14,
				paddingBottom: 14,
				borderRadius: 24,
				backgroundColor: SHEET,
				borderWidth: 1,
				borderColor: '#2f2e3e',
				elevation: 24,
				opacity: enter,
				transform: [
					{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [48, 0] }) },
					{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
				],
			},
		},
			h(Native.View, { style: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#4a495f', marginBottom: 10 } }),
			h(Native.View, { style: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 } },
				h(Native.View, { style: { flex: 1 } },
					text('Soundboard', { fontSize: 18, fontWeight: '800' }, { numberOfLines: 1 }),
					text(`${sounds.length} ${sounds.length === 1 ? 'sound' : 'sounds'}`, { color: MUTED, fontSize: 12 })),
				round('Search', query !== null, () => {
					setEditing(null)
					setQuery(query === null ? '' : null)
				}, text('🔍', { fontSize: 16 })),
				round(state?.hearSelf ? 'Stop hearing sounds yourself' : 'Hear sounds yourself', !!state?.hearSelf,
					() => run('hearSelf', !state?.hearSelf), text('🎧', { fontSize: 16, opacity: state?.hearSelf ? 1 : 0.6 })),
				round('Change button image', false, () => setEditing(''), state?.buttonIcon
					? h(Native.Image, { source: { uri: state.buttonIcon }, resizeMethod: 'resize', style: { width: 42, height: 42 } })
					: text('🎨', { fontSize: 16 })),
				round('Import sounds', false, () => run('import'), text('+', { fontSize: 24 }))),
			error ? text(error, { color: PINK, fontSize: 12, marginBottom: 6 }, { numberOfLines: 3, selectable: true }) : null,
			h(Native.ScrollView, { style: { flexGrow: 0, flexShrink: 1 }, keyboardShouldPersistTaps: 'handled', showsVerticalScrollIndicator: false },
				target === null ? browse() : h(Editor, { key: target, target, state, run, onDone: () => setEditing(null) })))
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
			open ? h(Panel, { width: Math.min(400, screen.width - 96), maxHeight: screen.height - 32, state, problem, run, queueMode, setQueueMode }) : null,
			h(Springy, {
				label: 'Vecon Soundboard',
				onPress: () => setOpen((value: boolean) => !value),
				outer: { position: 'absolute', right: 14, bottom: 138 },
				style: { width: 56, height: 56, borderRadius: 28, overflow: 'hidden', backgroundColor: CARD, borderWidth: 2, borderColor: open ? GLOW : '#3a3950', elevation: 12 },
			},
				image && !open
					? h(Native.Image, { source: { uri: image }, resizeMethod: 'resize', style: { width: 56, height: 56 } })
					: text(open ? '✕' : '🔊', { fontSize: 22 }),
				state?.soundboardOnly
					? h(Native.View, { style: { position: 'absolute', right: 2, bottom: 2, width: 20, height: 20, borderRadius: 10, backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' } },
						text('🤫', { fontSize: 11 }))
					: null))
	}

	function Settings() {
		const { state, problem, run } = useSoundboard(true, 1000)

		if (!state) return h(Native.View, { style: { padding: 16 } }, text(problem || 'Loading...', { color: MUTED }))
		const count = state.sounds.length

		return h(Native.ScrollView, { style: { backgroundColor: SHEET }, contentContainerStyle: { padding: 16, paddingTop: 0 } },
			section('What Others Hear'),
			group(
				h(Row, {
					title: 'Soundboard Only',
					subtitle: 'Your voice is never sent, only sounds',
					right: toggle(state.soundboardOnly, 'Soundboard only', (next: boolean) => run('soundboardOnly', next)),
				}),
				state.soundboardOnly
					? null
					: h(Row, {
						title: 'Replace Microphone',
						subtitle: 'Mutes your voice only while a sound plays',
						right: toggle(state.replaceMic, 'Replace microphone', (next: boolean) => run('replaceMic', next)),
					}),
				h(Native.View, { style: { paddingHorizontal: 16, paddingVertical: 8 } },
					h(VolumeSlider, { value: state.volume, onChange: (next: number) => run('volume', next) }))),
			section('What You Hear'),
			group(
				h(Row, {
					title: 'Hear Sounds Yourself',
					subtitle: 'Use headphones if others hear an echo',
					right: toggle(state.hearSelf, 'Hear sounds yourself', (next: boolean) => run('hearSelf', next)),
					last: !state.hearSelf,
				}),
				state.hearSelf
					? h(Native.View, { style: { paddingHorizontal: 16, paddingVertical: 8 } },
						h(VolumeSlider, { max: 1, value: state.myVolume, onChange: (next: number) => run('myVolume', next) }))
					: null),
			section('Round Button'),
			group(
				h(Row, {
					title: 'Button Image',
					subtitle: state.buttonIcon ? 'Custom image set' : 'Using the default icon',
					left: state.buttonIcon
						? h(Native.Image, { source: { uri: state.buttonIcon }, resizeMethod: 'resize', style: { width: 40, height: 40, borderRadius: 20 } })
						: null,
					right: chevron,
					onPress: () => run('setIcon', ''),
					last: !state.buttonIcon,
				}),
				state.buttonIcon ? h(Row, { title: 'Remove Image', danger: true, onPress: () => run('removeIcon', ''), last: true }) : null),
			section('Sounds'),
			group(h(Row, {
				title: 'Import Sounds',
				subtitle: `${count} ${count === 1 ? 'sound' : 'sounds'} saved`,
				right: chevron,
				onPress: () => run('import'),
				last: true,
			})),
			problem ? text(problem, { color: PINK, fontSize: 12, marginTop: 12 }, { selectable: true }) : null)
	}

	return { FloatingSoundboard, Settings }
}
