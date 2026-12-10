import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Backdrop } from './components/Backdrop'
import { useIdentity } from './hooks/useIdentity'
import Landing from './pages/Landing'
import Host from './pages/Host'
import Stage from './pages/Stage'
import Join from './pages/Join'

export default function App() {
  // Landing on any page is enough to be given an identity: an anonymous
  // Supabase session plus a device record. Nothing below has to wait for it.
  useIdentity()

  return (
    <BrowserRouter>
      <Backdrop />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/host" element={<Host />} />
        <Route path="/host/:code" element={<Host />} />
        {/* /e/:code is the presenter screen, /j/:code is what the QR points at */}
        <Route path="/e/:code" element={<Stage />} />
        <Route path="/j/:code" element={<Join />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
