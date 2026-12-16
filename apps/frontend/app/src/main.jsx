import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { getToken } from './api'
import Auth from './Auth'
import Lists from './Lists'
import ListView from './ListView'
import './styles.css'
import { applyTheme, getTheme } from './theme'

applyTheme(getTheme())

const Private = ({ children }) => (getToken() ? children : <Navigate to="/login" replace />)
const Public = ({ children }) => (getToken() ? <Navigate to="/" replace /> : children)

ReactDOM.createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/login" element={<Public><Auth mode="login" /></Public>} />
      <Route path="/signup" element={<Public><Auth mode="signup" /></Public>} />
      <Route path="/" element={<Private><Lists /></Private>} />
      <Route path="/lists/:id" element={<Private><ListView /></Private>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </BrowserRouter>
)
