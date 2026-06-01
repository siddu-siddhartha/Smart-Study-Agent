import { useEffect, useMemo, useRef, useState } from 'react';

const API_BASE = '/api';

const parseQuestions = (questionsText) => {
  const items = [];
  const blocks = questionsText.split(/\n(?=Question\s*\d+:?)/i);

  blocks.forEach((block) => {
    const questionMatch = /Question\s*\d+:?\s*([^\n]+)/i.exec(block);
    if (!questionMatch) return;

    const question = questionMatch[1].trim();
    const options = [];
    const optionRegex = /([A-D])\)\s*([^\n]+)/gi;
    let optionMatch;
    while ((optionMatch = optionRegex.exec(block)) !== null) {
      options.push({ label: optionMatch[1], text: optionMatch[2].trim() });
    }

    const correctMatch = /Correct\s*Answer:\s*([A-D])/i.exec(block);
    const correctAnswer = correctMatch ? correctMatch[1] : null;
    if (question && options.length >= 2) {
      items.push({ question, options, correctAnswer });
    }
  });

  return items.length ? items : [];
};

const formDataToObject = (formData) => {
  const obj = {};
  formData.forEach((value, key) => {
    obj[key] = value;
  });
  return obj;
};

function App() {
  const [view, setView] = useState('login');
  const [username, setUsername] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [summary, setSummary] = useState('Upload a document to see the summary.');
  const [questions, setQuestions] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [bookList, setBookList] = useState([]);
  const [referenceList, setReferenceList] = useState([]);
  const [topicQuery, setTopicQuery] = useState('');
  const [notesTopic, setNotesTopic] = useState('');
  const [fetching, setFetching] = useState(false);
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState('');
  const [quizOpen, setQuizOpen] = useState(false);
  const fileInputRef = useRef(null);

  const currentQuestion = useMemo(() => questions[activeQuestionIndex], [questions, activeQuestionIndex]);

  useEffect(() => {
    if (view === 'dashboard') {
      loadBooks();
      loadReferences();
    }
  }, [view]);

  const runRequest = async (url, options) => {
    try {
      const response = await fetch(url, {
        ...options,
        credentials: 'include'
      });
      const data = await response.json();
      return { response, data };
    } catch (err) {
      return { response: null, data: { error: 'Unable to connect to backend' } };
    }
  };

  const handleLoginSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setStatus('Logging in...');
    const form = new FormData(event.target);
    const payload = formDataToObject(form);

    const { response, data } = await runRequest(`${API_BASE}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (response?.ok) {
      setUsername(payload.username);
      setView('dashboard');
      setStatus('');
    } else {
      setError(data.error || 'Login failed');
      setStatus('');
    }
  };

  const handleRegisterSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setStatus('Creating account...');
    const form = new FormData(event.target);
    const payload = formDataToObject(form);

    const { response, data } = await runRequest(`${API_BASE}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (response?.ok) {
      setStatus('Account created. Please login.');
      setView('login');
      setTimeout(() => setStatus(''), 2500);
    } else {
      setError(data.error || 'Registration failed');
      setStatus('');
    }
  };

  const handleLogout = async () => {
    await runRequest(`${API_BASE}/logout`, { method: 'GET' });
    setView('login');
    setUsername('');
    setSummary('Upload a document to see the summary.');
    setQuestions([]);
    setChatMessages([]);
    setBookList([]);
    setReferenceList([]);
    setSelectedFile(null);
  };

  const handleFileChange = (event) => {
    setSelectedFile(event.target.files[0] || null);
  };

  const handleUploadFile = async (event) => {
    event.preventDefault();
    setError('');

    if (!selectedFile) {
      setError('Please choose a PDF or TXT file before uploading.');
      return;
    }

    setFetching(true);
    setStatus('Uploading file...');
    const formData = new FormData();
    formData.append('file', selectedFile);

    const { response, data } = await runRequest(`${API_BASE}/upload`, {
      method: 'POST',
      body: formData
    });

    if (!response?.ok) {
      setError(data.error || 'Upload failed');
      setStatus('');
      setFetching(false);
      return;
    }

    setSummary(data.summary || 'No summary available.');
    setQuestions(parseQuestions(data.questions || ''));
    setStatus('Upload successful!');
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setFetching(false);
  };

  const submitChat = async (message) => {
    if (!message) return;
    const userMessage = { role: 'user', text: message };
    setChatMessages((prev) => [...prev, userMessage]);

    const { response, data } = await runRequest(`${API_BASE}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message })
    });

    if (!response?.ok) {
      setChatMessages((prev) => [...prev, { role: 'assistant', text: data.error || 'Chat failed.' }]);
      return;
    }

    setChatMessages((prev) => [...prev, { role: 'assistant', text: data.response }]);
  };

  const handleChatSubmit = async (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const message = form.get('message').toString().trim();
    if (!message) return;
    event.target.reset();
    await submitChat(message);
  };

  const loadBooks = async () => {
    const { response, data } = await runRequest(`${API_BASE}/books`, { method: 'GET' });
    if (response?.ok) {
      setBookList(data);
    }
  };

  const loadReferences = async () => {
    const { response, data } = await runRequest(`${API_BASE}/references`, { method: 'GET' });
    if (response?.ok) {
      setReferenceList(data.research_papers || []);
    }
  };

  const askForExplanation = async () => {
    if (!topicQuery.trim()) {
      setError('Enter a topic to explain.');
      return;
    }

    setStatus('Generating explanation...');
    const { response, data } = await runRequest(`${API_BASE}/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: topicQuery })
    });

    if (!response?.ok) {
      setError(data.error || 'Explanation failed');
      setStatus('');
      return;
    }

    setChatMessages((prev) => [...prev, { role: 'assistant', text: data.response }]);
    setStatus('');
  };

  const generateNotes = async () => {
    if (!notesTopic.trim()) {
      setError('Enter a topic for notes.');
      return;
    }

    setStatus('Generating notes...');
    const { response, data } = await runRequest(`${API_BASE}/generate-notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: notesTopic })
    });

    if (!response?.ok) {
      setError(data.error || 'Notes generation failed');
      setStatus('');
      return;
    }

    setChatMessages((prev) => [...prev, { role: 'assistant', text: data.response }]);
    setStatus('');
  };

  const selectAnswer = (label) => {
    setSelectedAnswer(label);
  };

  const nextQuizQuestion = () => {
    if (!selectedAnswer) return;
    setActiveQuestionIndex((prev) => Math.min(prev + 1, questions.length - 1));
    setSelectedAnswer('');
  };

  if (view === 'login') {
    return (
      <div className="page-shell">
        <div className="auth-panel">
          <div className="brand-bar">
            <span className="brand-icon">🧠</span>
            <h1>Smart Study Agent</h1>
          </div>
          <p className="subtitle">Login to continue your study assistant.</p>
          <form className="form-stack" onSubmit={handleLoginSubmit}>
            <label>
              Username
              <input name="username" type="text" required placeholder="Enter username" />
            </label>
            <label>
              Password
              <input name="password" type="password" required placeholder="Enter password" />
            </label>
            <button type="submit" className="action-button">Login</button>
          </form>
          <div className="form-footer">
            <span>New here?</span>
            <button className="link-button" onClick={() => { setError(''); setStatus(''); setView('register'); }}>
              Create account
            </button>
          </div>
          {error && <div className="status error">{error}</div>}
          {status && <div className="status info">{status}</div>}
        </div>
      </div>
    );
  }

  if (view === 'register') {
    return (
      <div className="page-shell">
        <div className="auth-panel">
          <div className="brand-bar">
            <span className="brand-icon">🧠</span>
            <h1>Create Account</h1>
          </div>
          <p className="subtitle">Register for the Smart Study Agent.</p>
          <form className="form-stack" onSubmit={handleRegisterSubmit}>
            <label>
              Username
              <input name="username" type="text" required placeholder="Choose a username" />
            </label>
            <label>
              Email
              <input name="email" type="email" required placeholder="Enter email" />
            </label>
            <label>
              Password
              <input name="password" type="password" required placeholder="Create password" />
            </label>
            <button type="submit" className="action-button">Register</button>
          </form>
          <div className="form-footer">
            <span>Already registered?</span>
            <button className="link-button" onClick={() => { setError(''); setStatus(''); setView('login'); }}>
              Login instead
            </button>
          </div>
          {error && <div className="status error">{error}</div>}
          {status && <div className="status info">{status}</div>}
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-shell">
      <header className="dashboard-header">
        <div>
          <div className="brand-icon large">🧠</div>
          <div>
            <h1>Smart Study Agent</h1>
            <p>Your AI-powered learning companion</p>
          </div>
        </div>
        <div className="header-actions">
          <span className="user-tag">{username}</span>
          <button className="secondary-button" onClick={handleLogout}>Logout</button>
        </div>
      </header>

      <main className="dashboard-grid">
        <section className="card upload-card">
          <h2>Upload Document</h2>
          <p className="small-text">Select a PDF or TXT file for instant summarization and question generation.</p>
          <form onSubmit={handleUploadFile} className="upload-form">
            <label className="file-field">
              <span className="file-label">Choose file</span>
              <input ref={fileInputRef} type="file" accept=".pdf,.txt" onChange={handleFileChange} />
            </label>
            <div className="file-info">{selectedFile?.name || 'No file chosen'}</div>
            <button type="submit" className="action-button" disabled={fetching}>Upload</button>
          </form>
          {error && <div className="status error">{error}</div>}
          {status && <div className="status info">{status}</div>}
        </section>

        <section className="card summary-card">
          <div className="card-header">
            <h2>Summary</h2>
            <span className="label">AI Insight</span>
          </div>
          <div className="summary-content">{summary}</div>
        </section>

        <section className="card quiz-card">
          <div className="card-header">
            <h2>Question Bank</h2>
            <span className="label">Practice</span>
          </div>
          <p>{questions.length ? `${questions.length} questions ready` : 'Upload a document to generate quiz questions.'}</p>
          <button className="secondary-button" disabled={!questions.length} onClick={() => { setQuizOpen(true); setActiveQuestionIndex(0); }}>
            Start Quiz
          </button>
        </section>

        <section className="card chat-card">
          <div className="card-header">
            <h2>AI Chat</h2>
            <span className="label">Ask anything</span>
          </div>
          <div className="chat-window">
            {chatMessages.length ? (
              chatMessages.map((message, index) => (
                <div key={index} className={`chat-message ${message.role === 'assistant' ? 'assistant' : 'user'}`}>
                  {message.text}
                </div>
              ))
            ) : (
              <div className="chat-placeholder">Upload a document and ask a question about the material.</div>
            )}
          </div>
          <form className="chat-form" onSubmit={handleChatSubmit}>
            <input name="message" type="text" placeholder="Ask a question..." disabled={!summary || summary === 'Upload a document to see the summary.'} />
            <button type="submit" className="secondary-button" disabled={fetching || !questions.length}>Send</button>
          </form>
        </section>

        <section className="card tools-card">
          <h2>Study Tools</h2>
          <label>
            Explain topic
            <input value={topicQuery} onChange={(event) => setTopicQuery(event.target.value)} placeholder="Enter a concept" />
          </label>
          <button className="secondary-button" onClick={askForExplanation} disabled={!topicQuery.trim()}>Explain</button>
          <label>
            Generate notes
            <input value={notesTopic} onChange={(event) => setNotesTopic(event.target.value)} placeholder="Enter notes topic" />
          </label>
          <button className="secondary-button" onClick={generateNotes} disabled={!notesTopic.trim()}>Create Notes</button>
        </section>

        <section className="card books-card">
          <div className="card-header">
            <h2>Recommended Reads</h2>
            <span className="label">Resources</span>
          </div>
          <div className="grid-list">
            {bookList.map((book) => (
              <article key={book.id} className="resource-card">
                <h3>{book.title}</h3>
                <small>{book.author}</small>
                <p>{book.description}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      {quizOpen && currentQuestion && (
        <div className="quiz-modal">
          <div className="quiz-dialog">
            <div className="modal-header">
              <h3>Quiz Question {activeQuestionIndex + 1}</h3>
              <button className="icon-button" onClick={() => setQuizOpen(false)}>&times;</button>
            </div>
            <p>{currentQuestion.question}</p>
            <div className="options-list">
              {currentQuestion.options.map((option) => (
                <button
                  key={option.label}
                  className={`option-button ${selectedAnswer === option.label ? 'selected' : ''}`}
                  onClick={() => selectAnswer(option.label)}
                >
                  <strong>{option.label}</strong> {option.text}
                </button>
              ))}
            </div>
            <div className="modal-actions">
              <button className="secondary-button" onClick={() => setQuizOpen(false)}>Close</button>
              <button className="action-button" onClick={nextQuizQuestion} disabled={!selectedAnswer}>
                {activeQuestionIndex === questions.length - 1 ? 'Finish' : 'Next'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
