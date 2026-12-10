import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Backdrop } from './components/Backdrop'
import Landing from './pages/Landing'
import Host from './pages/Host'
import Stage from './pages/Stage'
import Join from './pages/Join'

export default function App() {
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
