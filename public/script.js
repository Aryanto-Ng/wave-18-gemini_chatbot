const form = document.getElementById('chat-form');
const input = document.getElementById('user-input');
const chatBox = document.getElementById('chat-box');
const sessionList = document.getElementById('session-list');
const newChatBtn = document.getElementById('new-chat-btn');
const sendBtn = document.getElementById('send-btn');
const stopBtn = document.getElementById('stop-btn');

let currentSessionId = sessionStorage.getItem('currentSessionId');
let abortController = null;

async function init() {
  if (!currentSessionId) {
    await createNewChat();
  } else {
    await loadChatHistory(currentSessionId);
  }
  loadSessions();
}

async function createNewChat() {
  const response = await fetch('/api/chat/new-session');
  const data = await response.json();
  currentSessionId = data.sessionId;
  sessionStorage.setItem('currentSessionId', currentSessionId);
  chatBox.innerHTML = '';
  loadSessions();
}

async function loadChatHistory(sessionId) {
  currentSessionId = sessionId;
  sessionStorage.setItem('currentSessionId', sessionId);
  chatBox.innerHTML = '';
  
  const response = await fetch(`/api/chat/history/${sessionId}`);
  const data = await response.json();
  data.history.forEach(msg => appendMessage(msg.role, msg.text));
  loadSessions();
}

async function loadSessions() {
  const response = await fetch('/api/chat/sessions');
  const data = await response.json();
  sessionList.innerHTML = '';
  data.sessions.reverse().forEach(session => {
    const { id, title } = session;
    const item = document.createElement('div');
    item.classList.add('session-item');
    if (id === currentSessionId) item.classList.add('active');
    item.onclick = () => loadChatHistory(id);

    const label = document.createElement('span');
    label.textContent = title;
    
    const delBtn = document.createElement('button');
    delBtn.innerHTML = '🗑️';
    delBtn.classList.add('delete-btn');
    delBtn.onclick = async (e) => {
      e.stopPropagation(); // Prevent loading history
      if (confirm('Delete this conversation?')) {
        const res = await fetch(`/api/chat/${id}`, { method: 'DELETE' });
        if (res.ok) {
          if (id === currentSessionId) await createNewChat();
          else await loadSessions();
        }
      }
    };

    item.appendChild(label);
    item.appendChild(delBtn);
    sessionList.appendChild(item);
  });
}

form.addEventListener('submit', async function (e) {
  e.preventDefault();

  const userMessage = input.value.trim();
  if (!userMessage) return;

  // 1. Add user message to UI
  appendMessage('user', userMessage);
  input.value = '';

  // 2. Add temporary "Thinking..." message
  const botMessageElement = appendMessage('model', '');
  botMessageElement.innerHTML = '<div class="spinner"></div><span>Gemini is thinking...</span>';
  botMessageElement.classList.add('thinking-message'); // Add class for animation

  // Setup AbortController for stopping generation
  abortController = new AbortController();
  sendBtn.style.display = 'none';
  stopBtn.style.display = 'block';

  try {
    // 3. Send request to backend
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: currentSessionId, userMessage }),
      signal: abortController.signal
    });

    const data = await response.json();

    if (response.ok && data.result) {
      // 4. Replace placeholder with AI response
      botMessageElement.innerHTML = ''; // Clear spinner
      botMessageElement.textContent = data.result;
      botMessageElement.classList.remove('thinking-message'); // Remove animation class
      chatBox.scrollTop = chatBox.scrollHeight; // Scroll down after content update
      
      // Refresh sessions to update titles (especially if this was the first message)
      await loadSessions();
    } else {
      botMessageElement.textContent = 'Sorry, no response received.';
      botMessageElement.classList.remove('thinking-message'); // Remove animation class
      chatBox.scrollTop = chatBox.scrollHeight;
    }
  } catch (error) {
    if (error.name === 'AbortError') {
      botMessageElement.textContent = 'Generation stopped.';
    } else {
      console.error('Error fetching chat:', error);
      botMessageElement.textContent = 'Failed to get response from server.';
    }
    botMessageElement.classList.remove('thinking-message');
    chatBox.scrollTop = chatBox.scrollHeight;
  } finally {
    // Restore UI state
    sendBtn.style.display = 'block';
    stopBtn.style.display = 'none';
    abortController = null;
  }
});

function appendMessage(sender, text) {
  const msg = document.createElement('div');
  msg.classList.add('message', sender);
  msg.textContent = text;
  chatBox.appendChild(msg);
  chatBox.scrollTop = chatBox.scrollHeight;
  return msg; // Return element so we can update its text later
}

stopBtn.onclick = () => {
  if (abortController) {
    abortController.abort();
  }
};

newChatBtn.onclick = createNewChat;

init();
