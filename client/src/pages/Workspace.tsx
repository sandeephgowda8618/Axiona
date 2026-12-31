import { authFetch } from '../services/session';
import { API_BASE_URL, API_ORIGIN } from '../config/api';
import React, { useState, useEffect } from 'react'
import '../styles/workspace-charts.css'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useProgress } from '../contexts/ProgressContext'
import TutorChat from '../components/TutorChat'
import { youtubeEmbedUrl } from '../services/youtube'
import { TutorSource } from '../services/tutor'
import { FileText, MessageSquare, Play, StickyNote, X } from 'lucide-react'
import { Worker } from '@react-pdf-viewer/core';
import { Viewer } from '@react-pdf-viewer/core';
import { defaultLayoutPlugin } from '@react-pdf-viewer/default-layout';
import { highlightPlugin } from '@react-pdf-viewer/highlight';
import { bookmarkPlugin } from '@react-pdf-viewer/bookmark';
import { searchPlugin } from '@react-pdf-viewer/search';
import { zoomPlugin } from '@react-pdf-viewer/zoom';
import { pageNavigationPlugin } from '@react-pdf-viewer/page-navigation';
import '@react-pdf-viewer/core/lib/styles/index.css';
import '@react-pdf-viewer/default-layout/lib/styles/index.css';
import '@react-pdf-viewer/highlight/lib/styles/index.css';
import '@react-pdf-viewer/bookmark/lib/styles/index.css';
import '@react-pdf-viewer/search/lib/styles/index.css';

interface WorkspaceContext {
  type: 'video' | 'pdf' | 'material' | 'book'
  content: any
  currentPage?: number
  timestamp?: number
  notes?: any[]
  progress?: number
  openedAt?: string
}

interface Note {
  id: string
  content: string
  timestamp?: number // For videos
  page?: number // For PDFs
  position?: { x: number; y: number } // For positioning
  createdAt: Date
  type: 'text' | 'highlight' | 'drawing'
}

// The open document survives a page refresh, for this browser tab only
const OPEN_CONTENT_KEY = 'workspaceContext'

const Workspace: React.FC = () => {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { trackWorkspaceOpen } = useProgress()
  const [context, setContext] = useState<WorkspaceContext | null>(null)
  const [notes, setNotes] = useState<Note[]>([])
  const [newNote, setNewNote] = useState('')
  const [selection, setSelection] = useState<string | null>(null)
  const [activePanel, setActivePanel] = useState<'notes' | 'chat'>('chat')
  
  // Video/PDF states
  const [currentTime, setCurrentTime] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)

  // Initialize PDF viewer plugins exactly like SubjectViewer
  const bookmarkPluginInstance = bookmarkPlugin();
  const searchPluginInstance = searchPlugin();
  const zoomPluginInstance = zoomPlugin();
  
  // Page navigation plugin with page change tracking
  const pageNavigationPluginInstance = pageNavigationPlugin({
    enableShortcuts: true,
  });
  
  // Selecting text in the PDF offers to ask the tutor about it
  const highlightPluginInstance = highlightPlugin({
    renderHighlightTarget: (props) => (
      <button
        type="button"
        className="absolute z-10 bg-indigo-600 text-white text-sm rounded px-3 py-1.5 shadow-lg hover:bg-indigo-700"
        style={{
          left: `${props.selectionRegion.left}%`,
          top: `${props.selectionRegion.top + props.selectionRegion.height}%`
        }}
        onClick={() => {
          setSelection(props.selectedText.trim().slice(0, 4000));
          setActivePanel('chat');
          props.cancel();
        }}
      >
        Ask the tutor
      </button>
    )
  });

  // Default layout plugin
  const defaultLayoutPluginInstance = defaultLayoutPlugin();

  useEffect(() => {
    // Check for transferred content from floating button
    const activeContent = localStorage.getItem('workspaceActiveContent');
    if (activeContent) {
      try {
        const parsedContent = JSON.parse(activeContent);
        console.log('🚀 Workspace received content:', parsedContent);
        
        const opened: WorkspaceContext = {
          type: parsedContent.type,
          content: {
            id: parsedContent.id,
            title: parsedContent.title,
            url: parsedContent.url,
            pdfData: parsedContent.pdfData,
            videoData: parsedContent.videoData
          },
          currentPage: parsedContent.currentPage || 1,
          timestamp: parsedContent.currentTime || 0,
          progress: parsedContent.progress || 0,
          notes: [],
          openedAt: parsedContent.transferredAt
        };
        setContext(opened);
        sessionStorage.setItem(OPEN_CONTENT_KEY, JSON.stringify(opened));

        // 🚀 Track workspace open for progress
        if (parsedContent.id && parsedContent.title) {
          const materialType = parsedContent.type === 'pdf' ? 'pdf' : 
                              parsedContent.type === 'video' ? 'video' : 
                              'reference';
          
          trackWorkspaceOpen(
            parsedContent.id, 
            parsedContent.title, 
            materialType as 'pdf' | 'reference' | 'video' | 'slide'
          );
        }
        
        if (parsedContent.currentPage) {
          setCurrentPage(parsedContent.currentPage);
        }
        if (parsedContent.currentTime) {
          setCurrentTime(parsedContent.currentTime);
        }
        
        // Set total pages for PDFs
        if (parsedContent.type === 'pdf' && parsedContent.pdfData?.pages) {
          setTotalPages(parsedContent.pdfData.pages);
        }
        
        // Clear the transferred content after loading
        localStorage.removeItem('workspaceActiveContent');
      } catch (error) {
        console.error('Error parsing transferred content:', error);
      }
    } else {
      const savedContext = sessionStorage.getItem(OPEN_CONTENT_KEY);
      if (savedContext) {
        try {
          const parsedContext = JSON.parse(savedContext);
          setContext(parsedContext);
          if (parsedContext.notes) {
            setNotes(parsedContext.notes);
          }
          if (parsedContext.timestamp) {
            setCurrentTime(parsedContext.timestamp);
          }
          if (parsedContext.currentPage) {
            setCurrentPage(parsedContext.currentPage);
          }
        } catch (error) {
          console.error('Error parsing workspace context:', error);
        }
      }
    }
  }, [])

  // Load notes from backend when context changes
  useEffect(() => {
    if (user?.id && context) {
      loadWorkspaceNotes();
    }
  }, [user?.id, context]);

  const loadWorkspaceNotes = async () => {
    if (!user?.id) return;

    try {
      const referenceId = context?.content?.id || context?.content?.gridFSFileId || 'workspace-general';
      const referenceType = context?.type || 'workspace';
      
      const url = `${API_BASE_URL}/pipeline/notes/reference/${referenceType}/${referenceId}?userId=${user.id}`;
      
      const response = await authFetch(url);
      const data = await response.json();
      
      if (data.success && data.data) {
        // Convert backend notes to local note format
        const convertedNotes: Note[] = data.data.map((backendNote: any) => ({
          id: backendNote._id,
          content: `${backendNote.title ? backendNote.title + ': ' : ''}${backendNote.content}`,
          timestamp: context?.type === 'video' ? backendNote.pageNumber : undefined,
          page: (context?.type === 'pdf' || context?.type === 'material' || context?.type === 'book') ? backendNote.pageNumber : undefined,
          createdAt: new Date(backendNote.createdAt),
          type: 'text'
        }));
        setNotes(convertedNotes);
      }
    } catch (error) {
      console.error('Error loading workspace notes:', error);
    }
  };

  const handleAddNote = async () => {
    if (!newNote.trim() || !user?.id) {
      if (!user?.id) {
        alert('Please sign in to save notes');
      }
      return;
    }

    try {
      const referenceId = context?.content?.id || context?.content?.gridFSFileId || 'workspace-general';
      const referenceType = context?.type || 'workspace';
      const referenceTitle = context?.content?.title || 'Workspace Content';
      
      const noteData = {
        userId: user.id,
        title: `${referenceTitle} - Page ${context?.type === 'pdf' ? currentPage : context?.type === 'video' ? Math.floor(currentTime / 60) + 'm' : 'Note'}`,
        content: newNote.trim(),
        context: 'workspace',
        referenceId,
        referenceType,
        referenceTitle,
        pageNumber: context?.type === 'video' ? currentTime : currentPage,
        tags: []
      };

      const response = await authFetch(`${API_BASE_URL}/pipeline/notes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(noteData)
      });

      const data = await response.json();
      
      if (data.success) {
        // Add note to local state
        const note: Note = {
          id: data.data._id,
          content: newNote,
          timestamp: context?.type === 'video' ? currentTime : undefined,
          page: (context?.type === 'pdf' || context?.type === 'material' || context?.type === 'book') ? currentPage : undefined,
          createdAt: new Date(),
          type: 'text'
        };
        setNotes([...notes, note]);
        setNewNote('');
        
        console.log('✅ Note saved successfully');
      } else {
        console.error('Failed to save note:', data.message);
        alert('Failed to save note. Please try again.');
      }
    } catch (error) {
      console.error('Error saving note:', error);
      alert('Error saving note. Please try again.');
    }
  }

  const handlePageChange = (page: number) => {
    setCurrentPage(page)
    if (context) sessionStorage.setItem(OPEN_CONTENT_KEY, JSON.stringify({ ...context, currentPage: page }))
  }

  // Tutor sources can be in another PDF of the same course
  const handleOpenSource = (source: TutorSource) => {
    if (!source.pdfId || !source.fileId || source.pdfId === context?.content?.id) {
      pageNavigationPluginInstance.jumpToPage(source.page - 1)
      return
    }
    const opened: WorkspaceContext = {
      type: 'material',
      content: { id: source.pdfId, title: source.title, url: `${API_BASE_URL}/pipeline/files/${source.fileId}` },
      currentPage: source.page
    }
    setSelection(null)
    setNotes([])
    setCurrentPage(source.page)
    setContext(opened)
    sessionStorage.setItem(OPEN_CONTENT_KEY, JSON.stringify(opened))
  }

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const renderContent = () => {
    if (!context) {
      return (
        <div className="flex-1 flex items-center justify-center bg-gray-100">
          <div className="text-center">
            <FileText className="h-16 w-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-700 mb-2">No Content Loaded</h3>
            <p className="text-gray-500">Open content from Study Materials, Library, or Tutorial Hub to start working.</p>
          </div>
        </div>
      )
    }

    switch (context.type) {
      case 'video':
        return (
          <div className="flex-1 bg-black relative">
            {/* Real Video Player */}
            {context.content?.url || context.content?.videoData?.videoUrl ? (
              <div className="w-full h-full">
                {context.content.videoData?.youtubeId || context.content.videoData?.youtubePlaylistId ? (
                  // YouTube Video
                  <iframe
                    width="100%"
                    height="100%"
                    src={youtubeEmbedUrl(context.content.videoData, currentTime)}
                    referrerPolicy="strict-origin-when-cross-origin"
                    title={context.content.title}
                    frameBorder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full"
                  />
                ) : (
                  // Regular Video
                  <video
                    className="w-full h-full object-contain"
                    controls
                    src={context.content.url || context.content.videoData?.videoUrl}
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  >
                    Your browser does not support the video tag.
                  </video>
                )}
              </div>
            ) : (
              // Fallback when no video URL
              <div className="w-full h-full bg-gray-900 flex items-center justify-center">
                <div className="text-white text-center">
                  <div className="w-32 h-32 bg-gray-700 rounded-full flex items-center justify-center mb-4 mx-auto">
                    <Play className="h-16 w-16 ml-2" />
                  </div>
                  <p className="text-lg">{context.content?.title}</p>
                  <p className="text-sm opacity-75">Video content not available</p>
                </div>
              </div>
            )}
          </div>
        )

      case 'pdf':
      case 'material':
      case 'book':
        return (
          <div className="flex-1 bg-white relative overflow-hidden">
            {/* Real PDF Viewer */}
            {context.content?.url || context.content?.pdfData?.fileUrl ? (
              <div className="h-full w-full flex flex-col overflow-hidden">
                {/* Document Header */}
                <div className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between flex-shrink-0 shadow-sm">
                  <div className="flex items-center space-x-4">
                    <div className="flex items-center space-x-2">
                      <FileText className="h-5 w-5 text-gray-500" />
                      <p className="text-sm font-semibold text-gray-900">{context.content?.title}</p>
                    </div>
                    <div className="flex items-center space-x-3 text-sm text-gray-600 bg-gray-50 px-3 py-1 rounded-full">
                      <span>Page {currentPage}</span>
                      {totalPages > 0 && (
                        <>
                          <span>of</span>
                          <span>{totalPages}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* PDF Viewer Container with proper constraints */}
                <div className="flex-1 min-h-0">
                  {(() => {
                    let pdfUrl = context.content.url || context.content.pdfData?.fileUrl;
                    
                    // Ensure PDF URL is absolute
                    if (pdfUrl && !pdfUrl.startsWith('http')) {
                      pdfUrl = `${API_ORIGIN}${pdfUrl}`;
                    }
                    
                    
                    return (
                      <div className="h-full bg-gray-100 relative overflow-hidden">
                        <Worker workerUrl={`https://unpkg.com/pdfjs-dist@3.4.120/build/pdf.worker.min.js`}>
                          <div style={{ height: '100%', width: '100%' }} className="relative">
                            <Viewer
                              key={pdfUrl}
                              fileUrl={pdfUrl}
                              plugins={[
                                defaultLayoutPluginInstance,
                                highlightPluginInstance,
                                bookmarkPluginInstance,
                                searchPluginInstance,
                                zoomPluginInstance,
                                pageNavigationPluginInstance,
                              ]}
                              theme="light"
                              defaultScale={1.2}
                              onDocumentLoad={(e) => {
                                setTotalPages(e.doc.numPages);
                              }}
                              initialPage={(context.currentPage || 1) - 1}
                              onPageChange={(e) => handlePageChange(e.currentPage + 1)}
                              renderLoader={(percentages: number) => (
                                <div className="flex items-center justify-center h-full bg-gray-50">
                                  <div className="text-center">
                                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
                                    <p className="text-sm text-gray-600">Loading PDF... {Math.round(percentages)}%</p>
                                  </div>
                                </div>
                              )}
                            />
                          </div>
                        </Worker>
                      </div>
                    );
                  })()}
                </div>
              </div>
            ) : (
              // Fallback when no PDF URL
              <div className="flex-1 overflow-auto bg-gray-50 p-8">
                <div className="bg-white shadow-lg mx-auto max-w-4xl min-h-screen">
                  <div className="p-8">
                    <div className="text-center mb-8">
                      <FileText className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                      <h2 className="text-2xl font-bold text-gray-800 mb-2">
                        {context.content?.title}
                      </h2>
                      <p className="text-gray-600">
                        PDF content not available. Please try opening the document again.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )

      default:
        return <div className="flex-1 bg-gray-100"></div>
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-0 top-16 bg-gray-50 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-2 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => navigate(-1)}
            className="p-2 hover:bg-gray-100 rounded-lg"
          >
            <X className="h-5 w-5" />
          </button>
          <div>
            <p className="text-lg font-semibold text-gray-900">Workspace</p>
            {context && (
              <p className="text-sm text-gray-600">
                {context.type === 'video' ? 'Video' : 
                 context.type === 'pdf' ? 'PDF' : 
                 context.type === 'material' ? 'Study Material' : 'Book'}: {context.content?.title}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* Main Content Area */}
        <div className="flex-1 flex overflow-hidden">
          {renderContent()}
        </div>

        {/* Right Sidebar - Notes & Chat */}
        <div className="w-96 bg-white border-l border-gray-200 flex flex-col flex-shrink-0">
          {/* Tab Navigation */}
          <div className="border-b border-gray-200">
            <div className="flex">
              <button
                onClick={() => setActivePanel('notes')}
                className={`flex-1 px-4 py-3 text-sm font-medium border-b-2 ${
                  activePanel === 'notes'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <StickyNote className="h-4 w-4 inline mr-2" />
                Notes ({notes.length})
              </button>
              <button
                onClick={() => setActivePanel('chat')}
                className={`flex-1 px-4 py-3 text-sm font-medium border-b-2 ${
                  activePanel === 'chat'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <MessageSquare className="h-4 w-4 inline mr-2" />
                Tutor
              </button>
            </div>
          </div>

          {/* Panel Content */}
          <div className="flex-1 min-h-0 flex flex-col">
            {activePanel === 'notes' ? (
              <>
                {/* Add Note */}
                <div className="p-4 border-b bg-gray-50">
                  <div className="mb-2">
                    <label className="text-sm font-medium text-gray-700">
                      Add Note
                      {context?.type === 'video' && ` at ${formatTime(currentTime)}`}
                      {(context?.type === 'pdf' || context?.type === 'material' || context?.type === 'book') && ` on page ${currentPage}`}
                    </label>
                  </div>
                  <textarea
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Write your note here..."
                    className="w-full p-3 border border-gray-300 rounded-lg resize-none text-sm"
                    rows={3}
                  />
                  <button
                    onClick={handleAddNote}
                    className="mt-2 w-full px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium"
                  >
                    Add Note
                  </button>
                </div>

                {/* Notes List */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {notes.map((note) => (
                    <div key={note.id} className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-medium text-yellow-700">
                          {note.timestamp !== undefined && `${formatTime(note.timestamp)}`}
                          {note.page !== undefined && `Page ${note.page}`}
                          {!note.timestamp && !note.page && 'General Note'}
                        </span>
                        <span className="text-xs text-gray-500">
                          {note.createdAt.toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-sm text-gray-800">{note.content}</p>
                    </div>
                  ))}
                  {notes.length === 0 && (
                    <div className="text-center py-8">
                      <StickyNote className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                      <p className="text-sm text-gray-500">No notes yet. Start taking notes!</p>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <TutorChat
                pdfId={context && context.type !== 'video' ? context.content?.id || null : null}
                title={context?.content?.title}
                currentPage={currentPage}
                selection={selection}
                onClearSelection={() => setSelection(null)}
                onOpenSource={handleOpenSource}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default Workspace
