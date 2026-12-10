/** Vecon Soundboard JavaScript entry point. */

export default plugin({
	start(api) {
		console.log('[Vecon Soundboard] JS started')
		console.log('[Vecon Soundboard] Watching for Discord voice/call modules...')

		const unsubscribe =
			api.discord.utils.modules.metro.subscriptions.onModuleFinishedImporting(
				(moduleId, path) => {
					const normalizedPath = path.toLowerCase()

					if (
						normalizedPath.includes('voice') ||
						normalizedPath.includes('call')
					) {
						console.log(
							'[Vecon Soundboard] Candidate voice/call module:',
							{ moduleId, path },
						)
					}
				},
			)

		api.cleanup(unsubscribe)
	},
	stop() {
		console.log('[Vecon Soundboard] JS stopped')
	},
})
