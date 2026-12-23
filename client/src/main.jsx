import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/baloo-2/wght.css'
import '@fontsource/mukta/400.css'
import '@fontsource/mukta/600.css'
import '@fontsource/mukta/700.css'
import './index.css'
import App from './App.jsx'
import useAppStore from './store/useAppStore'
import useAuthStore, { onSignedOutAtStart } from './store/useAuthStore'
import useCartStore from './store/useCartStore'
import useProductStore from './store/useProductStore'

// The cart and saved items follow the person: added to their account on sign-in, cleared on sign-out.
useAuthStore.subscribe(({ user }, previous) => {
  if (user?._id === previous.user?._id) return
  for (const store of [useCartStore, useProductStore]) {
    if (user) store.getState().attach(user._id)
    else store.getState().detach()
  }
})

onSignedOutAtStart(() => {
  // An expired session. A visitor's own cart has no owner and is kept.
  for (const store of [useCartStore, useProductStore]) if (store.getState().owner) store.getState().detach()
})

useAppStore.getState().start()
useAuthStore.getState().start()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
