/** Vecon Soundboard JavaScript entry point. */

import { createSoundboard } from './overlay'

const VOICE_PANEL_PATH = 'modules/voice_panel/native/VoicePanelUI.tsx'

function createUi(api: any) {
	const { React, ReactNative } = api.unscoped.react
	const { callNativeMethod } = api.unscoped.modules.native
	const call = (method: string, ...args: unknown[]) =>
		callNativeMethod(`com.mixicat.vecon.soundboard.${method}` as any, args as any)
	return createSoundboard(React, ReactNative, call)
}

function SettingsPage({ api }: { api: any }) {
	const React = api.unscoped.react.React
	// Built once, so the page is not remounted on every render.
	const [ui] = React.useState(() => createUi(api))
	return React.createElement(ui.Settings)
}

export default plugin({
	SettingsComponent: SettingsPage,
	start(api) {
		const { discord, patcher, react } = api.unscoped
		const { React } = react
		const { FloatingSoundboard } = createUi(api)

		api.cleanup(discord.utils.modules.finders.getModuleWithImportedPath(VOICE_PANEL_PATH, (exports: any) => {
			// VoicePanelUI is wrapped in React.memo, so the function to patch is `type`.
			api.cleanup(patcher.after(exports.default, 'type', (result: any) =>
				React.createElement(React.Fragment, null, result, React.createElement(FloatingSoundboard))))
		}))
	},
})
