import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import pkg from './package.json' with { type:'json' }

const buildId = process.env.GITHUB_SHA || `dev-${Date.now()}`
const builtAt = new Date().toISOString()

export default defineConfig({
  plugins: [
    react(),
    {
      name:'workset-release-info',
      enforce:'post',
      generateBundle(_options,bundle) {
        // Include deferred screens in the installed offline shell, not just initial scripts.
        const assets=Object.keys(bundle).filter(name=>/^assets\//.test(name)&&/\.(?:js|css|wasm)$/.test(name))
        this.emitFile({type:'asset',fileName:'offline-assets.json',source:JSON.stringify({buildId,assets})})
        this.emitFile({
          type:'asset',
          fileName:'version.json',
          source:JSON.stringify({appVersion:pkg.version,buildId,builtAt})
        })
      },
    },
  ],
  define:{
    __WORKSET_BUILD_ID__:JSON.stringify(buildId),
    __WORKSET_APP_VERSION__:JSON.stringify(pkg.version),
  },
  base: process.env.WORKSET_NATIVE_BUILD==='true' ? './' : process.env.GITHUB_ACTIONS ? '/WorkoutBoard/' : '/',
})
