import '@fontsource-variable/grenze-gotisch'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/600.css'
import '@fontsource/zilla-slab/400.css'
import '@fontsource/zilla-slab/400-italic.css'
import '@fontsource/zilla-slab/600.css'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
