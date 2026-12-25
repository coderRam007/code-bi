import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Workspace from './Workspace'
import App from './App'
import './style.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {import.meta.env.MODE === 'demo' ? <App source="sample" /> : <Workspace />}
  </StrictMode>,
)
