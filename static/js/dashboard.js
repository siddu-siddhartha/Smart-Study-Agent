// Dashboard JavaScript

// Initialize Dashboard
document.addEventListener('DOMContentLoaded', function() {
    const geminiEnabled = document.body.dataset.geminiEnabled === 'true';
    window.geminiEnabled = geminiEnabled;

    loadBooks();
    loadReferences();
    setupEventListeners();
    setupVoiceRecognition();
    initNeuralBackground();

    if (!geminiEnabled) {
        showOfflineFallbackMessage();
    }
});

function showOfflineFallbackMessage() {
    const message = document.createElement('div');
    message.className = 'alert alert-info text-center';
    message.textContent = 'AI features are running in offline fallback mode. Responses are limited but still available.';

    const container = document.querySelector('.container-fluid');
    if (container) {
        container.insertBefore(message, container.firstChild);
    }
}

// Neural background + mouse glow (shared with auth pages)
function initNeuralBackground(){
    const canvas = document.getElementById('neural-bg');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let w = 0, h = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nodes = [];
    const nodeCount = 42;

    function resize() {
        w = canvas.clientWidth = window.innerWidth;
        h = canvas.clientHeight = window.innerHeight;
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        nodes.length = 0;
        for (let i = 0; i < nodeCount; i++) {
            nodes.push({
                x: Math.random() * w,
                y: Math.random() * h,
                vx: (Math.random() - 0.5) * 0.35,
                vy: (Math.random() - 0.5) * 0.35,
                r: 1 + Math.random() * 2.2,
            });
        }
    }

    window.addEventListener('resize', resize);
    resize();

    function animate() {
        ctx.clearRect(0, 0, w, h);
        for (const n of nodes) {
            n.x += n.vx;
            n.y += n.vy;
            if (n.x < -40) n.x = w + 40;
            if (n.x > w + 40) n.x = -40;
            if (n.y < -40) n.y = h + 40;
            if (n.y > h + 40) n.y = -40;
        }

        for (let i = 0; i < nodes.length; i++) {
            for (let j = i + 1; j < nodes.length; j++) {
                const a = nodes[i];
                const b = nodes[j];
                const dx = a.x - b.x;
                const dy = a.y - b.y;
                const dist = Math.hypot(dx, dy);
                const maxDist = 160;
                if (dist < maxDist) {
                    const t = 1 - dist / maxDist;
                    ctx.strokeStyle = `rgba(96,165,250,${0.10 * t})`;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(b.x, b.y);
                    ctx.stroke();
                }
            }
        }

        for (const n of nodes) {
            ctx.fillStyle = 'rgba(99, 195, 255, 0.75)';
            ctx.beginPath();
            ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
            ctx.fill();
        }

        requestAnimationFrame(animate);
    }

    animate();

    // mouse glow tilt
    const glow = document.querySelector('.mouse-glow');
    const card = document.querySelector('.glass-widget');
    let raf = 0; let x=0,y=0;
    window.addEventListener('mousemove', (e)=>{
        x=e.clientX; y=e.clientY; if(raf) return; raf=requestAnimationFrame(()=>{ raf=0; if(glow) glow.style.transform = `translate(${x}px, ${y}px)`; if(card){ const rect=card.getBoundingClientRect(); const px=(x-rect.left)/rect.width; const py=(y-rect.top)/rect.height; const rx=(0.5-py)*6; const ry=(px-0.5)*8; card.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;} });
    });
    window.addEventListener('mouseleave', ()=>{ if(card) card.style.transform='rotateX(0deg) rotateY(0deg)'; });
}

function setupEventListeners() {
    // Upload
    document.getElementById('upload-form').addEventListener('submit', handleFileUpload);
    
    // Chat
    document.getElementById('send-btn').addEventListener('click', sendChatMessage);
    document.getElementById('chat-input').addEventListener('keypress', function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendChatMessage();
        }
    });
    
    // Voice
    document.getElementById('voice-btn').addEventListener('click', toggleVoice);
}

// File Upload Handler
async function handleFileUpload(e) {
    e.preventDefault();
    
    const fileInput = document.getElementById('file-input');
    const file = fileInput.files[0];
    
    if (!file) {
        alert('Please select a file');
        return;
    }
    
    const formData = new FormData();
    formData.append('file', file);
    
    const uploadStatus = document.getElementById('upload-status');
    uploadStatus.classList.remove('d-none');
    
    try {
        const response = await fetch('/upload', {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            alert('Upload failed: ' + (data.error || 'Unknown error'));
            return;
        }
        
        // Display summary
        document.getElementById('summary-content').textContent = data.summary;
        
        // Enable chat
        document.getElementById('chat-input').disabled = false;
        document.getElementById('send-btn').disabled = false;
        
        // Reset form
        fileInput.value = '';
    } catch (error) {
        alert('Error uploading file: ' + error.message);
    } finally {
        uploadStatus.classList.add('d-none');
    }
}

// Parse Questions from AI Response
// Chat Message Handler
async function sendChatMessage() {
    const input = document.getElementById('chat-input');
    const message = input.value.trim();
    
    if (!message) return;
    
    const chatMessages = document.getElementById('chat-messages');
    const userMsg = document.createElement('div');
    userMsg.className = 'chat-message user-message';
    userMsg.innerHTML = `<small>${escapeHtml(message)}</small>`;
    chatMessages.appendChild(userMsg);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    
    input.value = '';
    input.disabled = true;
    document.getElementById('send-btn').disabled = true;
    
    try {
        const response = await fetch('/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message })
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            const errorMsg = document.createElement('div');
            errorMsg.className = 'chat-message bot-message';
            errorMsg.innerHTML = `<small style="color: #ff6b6b;">Error: ${escapeHtml(data.error || 'Chat failed')}</small>`;
            chatMessages.appendChild(errorMsg);
            return;
        }
        
        const botMsg = document.createElement('div');
        botMsg.className = 'chat-message bot-message';
        botMsg.innerHTML = `<small>${escapeHtml(data.response)}</small>`;
        chatMessages.appendChild(botMsg);
        chatMessages.scrollTop = chatMessages.scrollHeight;
        speak(data.response);
    } catch (error) {
        const errorMsg = document.createElement('div');
        errorMsg.className = 'chat-message bot-message';
        errorMsg.innerHTML = `<small style="color: #ff6b6b;">Connection error</small>`;
        chatMessages.appendChild(errorMsg);
    } finally {
        input.disabled = false;
        document.getElementById('send-btn').disabled = false;
        input.focus();
    }
}

// Voice Recognition
let recognition;
let isListening = false;

function setupVoiceRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const voiceStatus = document.getElementById('voice-status');
    const voiceBtn = document.getElementById('voice-btn');
    const hasSpeechSynthesis = !!window.speechSynthesis;
    
    if (!hasSpeechSynthesis) {
        voiceStatus.textContent = 'Browser does not support speech synthesis';
        voiceBtn.disabled = true;
        return;
    }

    if (SpeechRecognition) {
        recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';
        
        recognition.onstart = () => {
            isListening = true;
            voiceStatus.textContent = 'Listening...';
            voiceBtn.style.opacity = '0.5';
        };
        
        recognition.onresult = (event) => {
            let transcript = '';
            for (let i = event.resultIndex; i < event.results.length; i++) {
                transcript += event.results[i][0].transcript;
            }
            
            voiceStatus.textContent = 'Processing...';
            document.getElementById('chat-input').value = transcript;
            sendChatMessage();
        };
        
        recognition.onerror = (event) => {
            voiceStatus.textContent = 'Error: ' + event.error;
            voiceBtn.style.opacity = '1';
            isListening = false;
        };
        
        recognition.onend = () => {
            isListening = false;
            voiceBtn.style.opacity = '1';
            if (!voiceStatus.textContent.includes('Error')) {
                voiceStatus.textContent = 'Click to speak';
            }
        };
    } else {
        voiceStatus.textContent = 'Speech recognition not supported in this browser';
        voiceBtn.disabled = true;
    }
}

function toggleVoice() {
    if (!recognition) {
        document.getElementById('voice-status').textContent = 'Voice assistant not available in this browser';
        return;
    }

    try {
        if (isListening) {
            recognition.abort();
        } else {
            recognition.start();
        }
    } catch (error) {
        document.getElementById('voice-status').textContent = 'Voice error: ' + error.message;
        console.error('Voice recognition error:', error);
    }
}

// Text-to-Speech
function speak(text) {
    const SpeechSynthesis = window.speechSynthesis;
    
    if (SpeechSynthesis) {
        SpeechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1;
        utterance.pitch = 1;
        utterance.volume = 1;
        SpeechSynthesis.speak(utterance);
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
            col.className = 'col-md-6 col-lg-4 col-xl-2';
            col.innerHTML = `
                <div class="book-card">
                    <h6>${escapeHtml(book.title)}</h6>
                    <div class="book-author">by ${escapeHtml(book.author)}</div>
                    <div class="book-category">${escapeHtml(book.category)}</div>
                    <div class="book-description">${escapeHtml(book.description)}</div>
                </div>
            `;
            container.appendChild(col);
        });
    } catch (error) {
        console.error('Error loading books:', error);
    }
}

// Load References
async function loadReferences() {
    try {
        const response = await fetch('/references');
        const data = await response.json();
        
        const container = document.getElementById('books-container');
        if (!container) return;
        
        let html = '<div class="row g-3">';
        
        // Research Papers Section
        if (data.research_papers && data.research_papers.length > 0) {
            html += '<div class="col-12"><h6 class="text-light mb-2"><i class="fas fa-flask"></i> Research Papers</h6></div>';
            data.research_papers.forEach(paper => {
                html += `
                    <div class="col-md-6 col-lg-4">
                        <div class="reference-card">
                            <h6>${escapeHtml(paper.title)}</h6>
                            <small class="text-muted">${escapeHtml(paper.authors)} (${paper.year})</small>
                            <p class="small my-2">${escapeHtml(paper.description)}</p>
                            <a href="${escapeHtml(paper.url)}" target="_blank" class="btn btn-sm btn-reference">
                                <i class="fas fa-external-link-alt"></i> Read Paper
                            </a>
                        </div>
                    </div>
                `;
            });
        }
        
        // Online Courses Section
        if (data.courses && data.courses.length > 0) {
            html += '<div class="col-12"><h6 class="text-light mb-2 mt-3"><i class="fas fa-graduation-cap"></i> Online Courses</h6></div>';
            data.courses.forEach(course => {
                html += `
                    <div class="col-md-6 col-lg-4">
                        <div class="reference-card">
                            <h6>${escapeHtml(course.title)}</h6>
                            <small class="text-muted">${escapeHtml(course.platform)} - ${escapeHtml(course.instructor)}</small>
                            <p class="small my-2"><i class="fas fa-clock"></i> ${course.duration} | ${course.level}</p>
                            <a href="${escapeHtml(course.url)}" target="_blank" class="btn btn-sm btn-reference">
                                <i class="fas fa-link"></i> Visit Course
                            </a>
                        </div>
                    </div>
                `;
            });
        }
        
        // Articles Section
        if (data.articles && data.articles.length > 0) {
            html += '<div class="col-12"><h6 class="text-light mb-2 mt-3"><i class="fas fa-newspaper"></i> Featured Articles</h6></div>';
            data.articles.forEach(article => {
                html += `
                    <div class="col-md-6 col-lg-4">
                        <div class="reference-card">
                            <h6>${escapeHtml(article.title)}</h6>
                            <small class="text-muted">${escapeHtml(article.source)} by ${escapeHtml(article.author)}</small>
                            <p class="small my-2"><i class="fas fa-book-open"></i> ${article.readTime}</p>
                            <a href="${escapeHtml(article.url)}" target="_blank" class="btn btn-sm btn-reference">
                                <i class="fas fa-read"></i> Read Article
                            </a>
                        </div>
                    </div>
                `;
            });
        }
        
        // Tools Section
        if (data.tools && data.tools.length > 0) {
            html += '<div class="col-12"><h6 class="text-light mb-2 mt-3"><i class="fas fa-tools"></i> Essential Tools</h6></div>';
            data.tools.forEach(tool => {
                html += `
                    <div class="col-md-6 col-lg-4">
                        <div class="reference-card">
                            <h6>${escapeHtml(tool.name)}</h6>
                            <small class="reference-badge">${escapeHtml(tool.category)}</small>
                            <p class="small my-2">${escapeHtml(tool.description)}</p>
                            <a href="${escapeHtml(tool.url)}" target="_blank" class="btn btn-sm btn-reference">
                                <i class="fas fa-external-link-alt"></i> Visit Site
                            </a>
                        </div>
                    </div>
                `;
            });
        }
        
        html += '</div>';
        container.innerHTML = html;
    } catch (error) {
        console.error('Error loading references:', error);
    }
}

// Utility Functions
function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
}
