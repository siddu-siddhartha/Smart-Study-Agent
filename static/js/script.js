/* Global Variables */
let quizQuestions = [];
let currentQuestionIndex = 0;
let quizScore = 0;
let extractedText = '';
let recognition = null; // Initialized only if SpeechRecognition is supported
let isListening = false;

// Initialize
document.addEventListener('DOMContentLoaded', function() {
    loadBooks();
    setupEventListeners();
    setupVoiceRecognition();
});

// Event Listeners
function setupEventListeners() {
    document.getElementById('upload-form').addEventListener('submit', handleFileUpload);
    document.getElementById('send-btn').addEventListener('click', sendChatMessage);
    document.getElementById('chat-input').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendChatMessage();
    });
    document.getElementById('quiz-btn').addEventListener('click', startQuiz);
    document.getElementById('next-btn').addEventListener('click', nextQuestion);
    document.getElementById('explain-btn').addEventListener('click', explainConcept);
    document.getElementById('notes-btn').addEventListener('click', generateNotes);
    document.getElementById('voice-btn').addEventListener('click', toggleVoice);
}

// File Upload Handler
async function handleFileUpload(e) {
    e.preventDefault();
    const fileInput = document.getElementById('file-input');
    const file = fileInput.files[0];
    
    if (!file) return;
    
    const formData = new FormData();
    formData.append('file', file);
    
    document.getElementById('upload-status').style.display = 'block';
    
    try {
        const response = await fetch('/upload', {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (data.error) {
            alert(data.error);
        } else {
            extractedText = data.filename;
            
            // Update Summary Widget
            document.getElementById('summary-content').innerHTML = 
                `<div class="summary-text">${data.summary}</div>`;
            
            // Parse and store questions
            quizQuestions = parseQuestions(data.questions);
            document.getElementById('questions-content').innerHTML = 
                `<small class="text-success"><i class="fas fa-check"></i> ${quizQuestions.length} questions generated</small>`;
            
            // Enable buttons
            enableButtons();
            
            fileInput.value = '';
            alert('Document uploaded successfully!');
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Error uploading file');
    } finally {
        document.getElementById('upload-status').style.display = 'none';
    }
}

// Chat Handler
async function sendChatMessage() {
    const input = document.getElementById('chat-input');
    const message = input.value.trim();
    
    if (!message) return;
    
    const chatMessages = document.getElementById('chat-messages');
    
    // Add user message
    const userMsg = document.createElement('div');
    userMsg.className = 'chat-message user-message';
    userMsg.textContent = message;
    chatMessages.appendChild(userMsg);
    
    input.value = '';
    chatMessages.scrollTop = chatMessages.scrollHeight;
    
    try {
        const response = await fetch('/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message })
        });
        
        const data = await response.json();
        
        // Add bot message
        const botMsg = document.createElement('div');
        botMsg.className = 'chat-message bot-message';
        botMsg.textContent = data.response;
        chatMessages.appendChild(botMsg);
        chatMessages.scrollTop = chatMessages.scrollHeight;
        
        // Text-to-speech
        speak(data.response);
    } catch (error) {
        console.error('Error:', error);
    }
}

// Parse Questions
function parseQuestions(questionsText) {
    const questions = [];
    const lines = questionsText.split('\n');
    let currentQuestion = null;
    let options = [];
    let correctAnswer = null;
    
    for (let line of lines) {
        line = line.trim();
        if (line.startsWith('Question')) {
            if (currentQuestion) {
                questions.push({ question: currentQuestion, options, correct: correctAnswer });
            }
            currentQuestion = line;
            options = [];
            correctAnswer = null;
        } else if (line.match(/^[A-D]\)/)) {
            options.push(line);
        } else if (line.startsWith('Correct Answer:')) {
            correctAnswer = line.split(':')[1].trim();
        }
    }
    
    if (currentQuestion) {
        questions.push({ question: currentQuestion, options, correct: correctAnswer });
    }
    
    return questions;
}

// Start Quiz
function startQuiz() {
    if (quizQuestions.length === 0) {
        alert('Please upload a document first!');
        return;
    }
    
    currentQuestionIndex = 0;
    quizScore = 0;
    
    const modal = new bootstrap.Modal(document.getElementById('quizModal'));
    modal.show();
    
    showQuestion();
}

// Show Question
function showQuestion() {
    if (currentQuestionIndex >= quizQuestions.length) {
        alert(`Quiz completed! Your score: ${quizScore}/${quizQuestions.length}`);
        document.getElementById('quizModal').querySelector('.btn-close').click();
        return;
    }
    
    const q = quizQuestions[currentQuestionIndex];
    document.getElementById('question-display').innerHTML = 
        `<h5>${currentQuestionIndex + 1}. ${q.question}</h5>`;
    
    const optionsDiv = document.getElementById('options');
    optionsDiv.innerHTML = '';
    
    q.options.forEach(option => {
        const btn = document.createElement('button');
        btn.className = 'option-btn';
        btn.textContent = option;
        btn.onclick = () => selectOption(option, q.correct, btn);
        optionsDiv.appendChild(btn);
    });
}

// Select Option
function selectOption(selected, correct, btn) {
    const selectedLetter = selected.charAt(0);
    
    if (selectedLetter === correct) {
        quizScore++;
        btn.classList.add('correct');
        btn.textContent += ' ✓';
    } else {
        btn.classList.add('incorrect');
        btn.textContent += ' ✗';
    }
    
    document.querySelectorAll('.option-btn').forEach(b => b.disabled = true);
    document.getElementById('next-btn').disabled = false;
}

// Next Question
function nextQuestion() {
    currentQuestionIndex++;
    document.getElementById('next-btn').disabled = true;
    showQuestion();
}

// Explain Concept
async function explainConcept() {
    const topic = prompt('What concept would you like explained?');
    if (!topic) return;
    
    try {
        const response = await fetch('/explain', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic })
        });
        
        const data = await response.json();
        alert(data.response);
        speak(data.response);
    } catch (error) {
        console.error('Error:', error);
    }
}

// Generate Notes
async function generateNotes() {
    const topic = prompt('What topic would you like notes for?');
    if (!topic) return;
    
    try {
        const response = await fetch('/generate-notes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic })
        });
        
        const data = await response.json();
        alert(data.response);
        speak(data.response);
    } catch (error) {
        console.error('Error:', error);
    }
}

// Load Books
async function loadBooks() {
    try {
        const response = await fetch('/books');
        const books = await response.json();
        
        const container = document.getElementById('books-container');
        container.innerHTML = '';
        
        books.forEach(book => {
            const col = document.createElement('div');
            col.className = 'col-md-6 col-lg-4';
            col.innerHTML = `
                <div class="book-card">
                    <div class="book-title"><i class="fas fa-book"></i> ${book.title}</div>
                    <div class="book-author">by ${book.author}</div>
                    <div class="book-category">${book.category}</div>
                    <p class="small mt-2">${book.description}</p>
                </div>
            `;
            container.appendChild(col);
        });
    } catch (error) {
        console.error('Error loading books:', error);
    }
}

/* Voice Recognition Setup */
function setupVoiceRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const voiceStatus = document.getElementById('voice-status');
    const voiceBtn = document.getElementById('voice-btn');

    if (!window.speechSynthesis) {
        if (voiceStatus) voiceStatus.textContent = 'Speech synthesis not supported in this browser';
        if (voiceBtn) {
            voiceBtn.disabled = true;
            voiceBtn.style.opacity = '0.5';
        }
        recognition = null;
        return;
    }

    if (!SpeechRecognition) {
        if (voiceStatus) voiceStatus.textContent = 'Speech recognition not supported in this browser';
        if (voiceBtn) {
            voiceBtn.disabled = true;
            voiceBtn.style.opacity = '0.5';
        }
        recognition = null;
        return;
    }

    recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
        isListening = true;
        if (voiceStatus) voiceStatus.textContent = 'Listening...';
        if (voiceBtn) voiceBtn.classList.add('active');
    };

    recognition.onresult = (event) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript;
        }

        const transcriptEl = document.getElementById('voice-transcript');
        if (transcriptEl) {
            transcriptEl.textContent = `You said: "${transcript}"`;
            transcriptEl.style.display = 'block';
        }

        // Send to chat
        sendVoiceMessage(transcript);
    };

    recognition.onerror = (event) => {
        if (voiceStatus) voiceStatus.textContent = `Error: ${event.error}`;
        isListening = false;
    };

    recognition.onend = () => {
        isListening = false;
        if (voiceStatus) voiceStatus.textContent = 'Click microphone to speak';
        if (voiceBtn) voiceBtn.classList.remove('active');
    };
}

// Toggle Voice
function toggleVoice() {
    if (!recognition) {
        const voiceStatus = document.getElementById('voice-status');
        if (voiceStatus) voiceStatus.textContent = 'Voice assistant is not available';
        return;
    }

    try {
        if (isListening) {
            recognition.stop();
        } else {
            recognition.start();
        }
    } catch (e) {
        const voiceStatus = document.getElementById('voice-status');
        if (voiceStatus) voiceStatus.textContent = 'Voice error: ' + e.message;
        console.error('Voice toggle error:', e);
    }
}

// Send Voice Message
async function sendVoiceMessage(message) {
    try {
        const response = await fetch('/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message })
        });
        
        const data = await response.json();
        document.getElementById('voice-response').textContent = data.response;
        document.getElementById('voice-response').style.display = 'block';
        
        speak(data.response);
    } catch (error) {
        console.error('Error:', error);
    }
}

// Text-to-Speech
function speak(text) {
    if (!window.speechSynthesis) {
        console.warn('Speech synthesis is not supported.');
        return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    window.speechSynthesis.speak(utterance);
}

// Enable Buttons
function enableButtons() {
    document.getElementById('chat-input').disabled = false;
    document.getElementById('send-btn').disabled = false;
    document.getElementById('quiz-btn').disabled = false;
    document.getElementById('explain-btn').disabled = false;
    document.getElementById('notes-btn').disabled = false;
}
