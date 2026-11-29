import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import NoPhoto from './NoPhoto'
import './styles.css'
import './appearance.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

const noPhotoRoot = document.getElementById('no-photo-root')
if (noPhotoRoot) {
  ReactDOM.createRoot(noPhotoRoot).render(
    <React.StrictMode>
      <NoPhoto />
    </React.StrictMode>,
  )
}
