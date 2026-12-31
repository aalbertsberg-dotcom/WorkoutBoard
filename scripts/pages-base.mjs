// Keep local/native builds unchanged and derive the published web base from
// GitHub Pages metadata. Empty base_path denotes a custom-domain root.
export function worksetBuildBase(env={}){
 if(env.WORKSET_NATIVE_BUILD==='true')return './'
 if(!env.GITHUB_ACTIONS)return '/'
 const path=env.WORKSET_PAGES_BASE
 if(path===undefined)return '/WorkoutBoard/'
 if(path===''||path==='/')return '/'
 if(path==='/WorkoutBoard'||path==='/WorkoutBoard/')return '/WorkoutBoard/'
 throw Error('Unexpected WorkSet Pages base path')
}
