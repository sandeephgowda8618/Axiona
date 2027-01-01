import React from 'react'
import { Routes, Route, Navigate, useParams } from 'react-router-dom'
import Layout from '../components/Layout'
import ProtectedRoute from '../components/ProtectedRoute'
import RoadmapCheckRoute from '../components/RoadmapCheckRoute'
import StudentLanding from '../pages/StudentLanding'
import LoginPage from '../pages/LoginPage'
import ConferenceLobby from '../pages/ConferenceLobby'
import ConferenceMeeting from '../pages/ConferenceMeeting'
import QuizSelection from '../pages/QuizSelection'
import RoadmapPage from '../pages/RoadmapPage'
import QuizMaker from '../pages/QuizMaker'
import QuizExam from '../pages/QuizExam'
import QuizResults from '../pages/QuizResults'
import SettingsPage from '../pages/SettingsPage'
import MyRack from '../pages/MyRack'
import StudyBuddy from '../pages/StudyBuddy'
import TutorialHub from '../pages/TutorialHub'
import HomePage from '../pages/HomePage'
import MaterialsPage from '../pages/MaterialsPage'
import Workspace from '../pages/Workspace'
import AdminConsole from '../pages/AdminConsole'
import NotFoundPage from '../pages/NotFoundPage'

/** Old subject links */
const ToSubject: React.FC = () => {
  const { subjectName, domain } = useParams()
  return <Navigate to={`/study-materials?subject=${encodeURIComponent(subjectName ?? domain ?? '')}`} replace />
}

const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Public Routes - No Navigation */}
      <Route path="/" element={<StudentLanding />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/auth" element={<Navigate to="/login" replace />} />
      
      {/* Protected Routes - With Navigation AND Roadmap Check */}
      <Route path="/dashboard" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <Layout><HomePage /></Layout>
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      <Route path="/roadmap" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <Layout><RoadmapPage /></Layout>
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      <Route path="/profile" element={<Navigate to="/dashboard" replace />} />
      
      {/* Conference Routes */}
      <Route path="/conference" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <Layout><ConferenceLobby /></Layout>
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      <Route path="/conference/:roomId" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <ConferenceMeeting />
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      
      {/* Quiz Routes */}
      <Route path="/quiz" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <Layout><QuizSelection /></Layout>
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      <Route path="/quiz/new" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <Layout><QuizMaker /></Layout>
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      <Route path="/quiz/:quizId" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <QuizExam />
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      <Route path="/quiz/:quizId/results" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <Layout><QuizResults /></Layout>
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      
      {/* Study Material Routes */}
      <Route path="/my-rack" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <Layout><MyRack /></Layout>
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      <Route path="/study-materials" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <Layout><MaterialsPage /></Layout>
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      <Route path="/studypes/:subjectName" element={<ToSubject />} />
      <Route path="/subject/:domain" element={<ToSubject />} />
      <Route path="/pdf/:pdfId" element={<Navigate to="/study-materials" replace />} />
      <Route path="/library" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <Layout><MaterialsPage books /></Layout>
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      <Route path="/library/reader/:bookId" element={<Navigate to="/library" replace />} />
      <Route path="/tutorial-hub" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <Layout><TutorialHub /></Layout>
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      <Route path="/tutorial-player/:tutorialId" element={<Navigate to="/tutorial-hub" replace />} />
      <Route path="/video/:id" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <Layout><Workspace /></Layout>
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      
      {/* AI Assistant */}
      <Route path="/study-buddy" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <Layout><StudyBuddy /></Layout>
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      
      {/* Workspace */}
      <Route path="/workspace" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <Layout><Workspace /></Layout>
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      
      {/* Settings */}
      <Route path="/settings" element={
        <ProtectedRoute>
          <RoadmapCheckRoute>
            <Layout><SettingsPage /></Layout>
          </RoadmapCheckRoute>
        </ProtectedRoute>
      } />
      
      {/* Admin Routes */}
      <Route path="/admin/*" element={
        <ProtectedRoute>
          <AdminConsole />
        </ProtectedRoute>
      } />
      
      {/* 404 Page */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

export default AppRoutes
