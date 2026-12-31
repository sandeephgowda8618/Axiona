import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon, Input } from '../components/ui';
import { meetingsAPI } from '../services/meetingsAPI';
import { useAuth } from '../contexts/AuthContext';

const ConferenceLobby: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [roomId, setRoomId] = useState('');
  const [password, setPassword] = useState('');
  const [createRoomPassword, setCreateRoomPassword] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState('');

  const handleCreateRoom = async () => {
    if (!user) {
      setError('Please log in to create a meeting');
      return;
    }

    setIsCreating(true);
    setError('');

    try {
      const response = await meetingsAPI.createMeeting({
        title: 'Study Session',
        description: 'Video conference study session',
        roomPassword: createRoomPassword || undefined,
        createdBy: user.id
      });

      // Navigate to the newly created meeting
      navigate(`/conference/${response.data.meetingId}`, {
        state: { meeting: response.data }
      });
    } catch (err) {
      setError('Failed to create meeting. Please try again.');
      console.error('Create meeting error:', err);
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinRoom = async () => {
    if (!roomId.trim()) {
      setError('Please enter a room ID');
      return;
    }

    if (!user) {
      setError('Please log in to join a meeting');
      return;
    }

    setIsJoining(true);
    setError('');

    try {
      // Get meeting info first to check if password is required
      const response = await meetingsAPI.getMeetingInfo(roomId);
      const meetingInfo = response.data;
      
      if (meetingInfo.requiresPassword && !password) {
        setError('This meeting requires a password');
        setIsJoining(false);
        return;
      }

      if (meetingInfo.isFull) {
        setError('This meeting is full (maximum 6 participants)');
        setIsJoining(false);
        return;
      }

      // Navigate to meeting - the MeetingRoom component will handle joining
      navigate(`/conference/${roomId}`, {
        state: { password, requiresPassword: meetingInfo.requiresPassword }
      });
    } catch (err) {
      setError('Meeting not found or invalid room ID');
      console.error('Join meeting error:', err);
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <>
      <div>
        <h1>Study together</h1>
        <p className="ax-soft" style={{ marginTop: 10, fontSize: 18 }}>Join a friend’s room or open your own. It runs in the browser.</p>
      </div>
      {error && <p role="alert" className="ax-notice ax-notice-bad">{error}</p>}
      <div className="ax-rooms">
        <form className="ax-panel" onSubmit={event => { event.preventDefault(); handleJoinRoom(); }}>
          <h2>Join a room</h2>
          <Input label="Room ID" hint="Ask the person who created the room" autoComplete="off" value={roomId} onChange={event => setRoomId(event.target.value)} />
          <Input label="Password" type="password" autoComplete="off" placeholder="Only if the room has one" value={password} onChange={event => setPassword(event.target.value)} />
          <button type="submit" className="ax-btn ax-btn-main" disabled={isJoining}>{isJoining ? 'Joining…' : 'Join room'}</button>
        </form>
        <form className="ax-box" onSubmit={event => { event.preventDefault(); handleCreateRoom(); }}>
          <h2>Create a room</h2>
          <p>You get a room ID to share as soon as you enter.</p>
          <Input label="Password (optional)" type="password" autoComplete="new-password" placeholder="Add one to keep the room private" value={createRoomPassword} onChange={event => setCreateRoomPassword(event.target.value)} />
          <button type="submit" className="ax-btn" style={{ borderColor: 'var(--blue)', color: 'var(--link)' }} disabled={isCreating}>{isCreating ? 'Creating…' : 'Create and enter'}</button>
        </form>
      </div>
      <div className="ax-between ax-tips">
        {([['copy', 'Share the room ID with friends'], ['lock', 'Use a password for private sessions'], ['people', 'Up to 6 people in a room']] as const).map(([icon, text]) => (
          <span key={text} className="ax-row"><span style={{ color: 'var(--wine)' }}><Icon name={icon} size={22} /></span>{text}</span>
        ))}
      </div>
    </>
  );
};

export default ConferenceLobby;
