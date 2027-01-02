import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { initialsOf } from '../components/Layout';
import { Icon, IconName } from '../components/ui';
import { useVideoConference } from '../hooks/useVideoConference';
import { useAuth } from '../contexts/AuthContext';
import '../styles/axiona.css';

const ConferenceMeeting: React.FC = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());

  const {
    // State
    isConnected,
    isConnecting,
    connectionError,
    participants,
    localStream,
    remoteStreams,
    isAudioMuted,
    isVideoMuted,
    isScreenSharing,
    messages,
    isHandRaised,
    // Actions
    disconnect,
    joinMeeting,
    leaveMeeting,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    sendMessage,
    toggleHandRaise
  } = useVideoConference({
    onError: (error) => {
      console.error('Video conference error:', error);
      setProblem(error.message);
    }
  });

  const leaveRef = useRef(leaveMeeting);
  leaveRef.current = leaveMeeting;

  // Join once per room. Leaving goes through a ref, because leaveMeeting changes on every update.
  useEffect(() => {
    if (!roomId || !user) return;
    let isOpen = true;
    joinMeeting(roomId, location.state?.password).catch(error => {
      console.error('Failed to join meeting:', error);
      if (isOpen) setProblem('Could not join this room. Go back and check the room ID and password.');
    });
    return () => {
      isOpen = false;
      leaveRef.current();
      disconnect();
    };
  }, [roomId, user?.id]);

  useEffect(() => {
    // Set local video stream
    if (localStream && localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, participants.length]);

  useEffect(() => {
    // Update remote video streams
    remoteStreams.forEach((stream: MediaStream, userId: string) => {
      const videoElement = remoteVideoRefs.current.get(userId);
      if (videoElement) {
        videoElement.srcObject = stream;
      }
    });
  }, [remoteStreams, participants.length]);

  const handleSendMessage = () => {
    if (newMessage.trim()) {
      sendMessage(newMessage);
      setNewMessage('');
    }
  };

  // Closing the page leaves the room
  const handleLeaveMeeting = () => navigate('/conference');

  const copyInvite = async () => {
    await navigator.clipboard.writeText(roomId ?? '');
    setCopied(true);
  };

  if (!user) return null;

  const tile = (participant: any, index: number) => {
    const isMe = participant.userId === user.id;
    const name = participant.userName || participant.userEmail || 'Guest';
    const isMuted = isMe ? isAudioMuted : participant.isAudioMuted;
    const hasVideo = isMe ? !!localStream && !isVideoMuted : remoteStreams.has(participant.userId) && !participant.isVideoMuted;
    return (
      <div key={participant.userId || index} className={`ax-tile ${isMe ? 'me' : index % 2 ? 'blue' : 'rose'}`}>
        <b aria-hidden="true">{initialsOf(name)}</b>
        <video
          ref={isMe ? localVideoRef : (element) => {
            if (element && participant.userId) remoteVideoRefs.current.set(participant.userId, element);
          }}
          autoPlay
          playsInline
          muted={isMe}
          style={{ opacity: hasVideo ? 1 : 0 }}
        />
        <span>
          <Icon name={isMuted ? 'micOff' : 'mic'} size={18} />
          {name}{isMe && ' (you)'}{!hasVideo && ', camera off'}{participant.isScreenSharing && ', sharing screen'}{participant.isHandRaised && ', hand up'}
        </span>
      </div>
    );
  };

  const control = (label: string, icon: IconName, isOn: boolean, onClick: () => void) => (
    <button type="button" className={isOn ? 'on' : ''} aria-pressed={isOn} onClick={onClick}><Icon name={icon} size={24} />{label}</button>
  );

  return (
    <div className="ax ax-call">
      <div className="ax-call-stage">
        <header>
          <h1>Room {roomId}</h1>
          <span role="status">{isConnecting ? 'Connecting…' : `${participants.length} ${participants.length === 1 ? 'person' : 'people'}${isConnected ? ', connected' : ''}`}</span>
        </header>
        {(problem || connectionError) && (
          <p role="alert" className="ax-notice ax-notice-bad">{problem || connectionError} <button type="button" className="ax-cite" onClick={handleLeaveMeeting}>Back to the lobby</button></p>
        )}
        <div className="ax-tiles">
          {participants.map(tile)}
          {participants.length < 6 && (
            <div className="ax-tile empty">
              <p>Waiting for more people</p>
              <button type="button" onClick={copyInvite}><Icon name="copy" size={18} />{copied ? 'Room ID copied' : 'Copy room ID'}</button>
            </div>
          )}
        </div>
        <div className="ax-controls">
          {control(isAudioMuted ? 'Unmute' : 'Mute', isAudioMuted ? 'micOff' : 'mic', isAudioMuted, toggleAudio)}
          {control(isVideoMuted ? 'Start video' : 'Stop video', 'video', isVideoMuted, toggleVideo)}
          {control(isScreenSharing ? 'Stop sharing' : 'Share', 'share', isScreenSharing, toggleScreenShare)}
          {control(isHandRaised ? 'Lower hand' : 'Raise hand', 'people', isHandRaised, toggleHandRaise)}
          <button type="button" className="leave" onClick={handleLeaveMeeting}>Leave</button>
        </div>
      </div>
      <aside>
        <h2 style={{ fontSize: 26 }}>Chat</h2>
        <div className="ax-messages" aria-live="polite">
          {messages.length === 0 && <p className="ax-soft">No messages yet.</p>}
          {messages.map((message: any, index: number) => (
            <div key={index}>
              <span className="ax-avatar" aria-hidden="true">{initialsOf(message.userName)}</span>
              <div>
                <strong>{message.userId === user.id ? 'You' : message.userName}</strong> <small className="ax-soft">{new Date(message.timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</small>
                <p>{message.message}</p>
              </div>
            </div>
          ))}
        </div>
        <form className="ax-ask-row" onSubmit={event => { event.preventDefault(); handleSendMessage(); }}>
          <input className="ax-input" value={newMessage} onChange={event => setNewMessage(event.target.value)} aria-label="Message" placeholder="Type a message" />
          <button type="submit" className="ax-btn ax-btn-square ax-btn-main" disabled={!newMessage.trim()} aria-label="Send"><Icon name="send" /></button>
        </form>
      </aside>
    </div>
  );
};

export default ConferenceMeeting;
