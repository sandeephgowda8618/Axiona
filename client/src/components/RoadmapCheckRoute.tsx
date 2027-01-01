import React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import Layout from './Layout'
import RoadmapForm from './RoadmapForm'

/** New students plan their roadmap first, or skip it. Everyone else goes straight to the page. */
const RoadmapCheckRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, updateRoadmapCompleted } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  if (!user || user.roadmapCompleted || pathname === '/roadmap') return <>{children}</>
  return (
    <Layout>
      <RoadmapForm cancelLabel="Skip for now" onCancel={() => updateRoadmapCompleted(true)}
        onSaved={() => { updateRoadmapCompleted(true); navigate('/roadmap') }} />
    </Layout>
  )
}

export default RoadmapCheckRoute
