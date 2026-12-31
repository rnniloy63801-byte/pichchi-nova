'use strict';
const $ = selector => document.querySelector(selector);
const chat = $('#chat');
const promptInput = $('#prompt');
const CHAT_KEY = 'nova-chat-v2';
const TASK_KEY = 'nova-tasks-v1';
let history = [];
let speakEnabled = localStorage.getItem('nova-voice') !== 'false';
let installPrompt = null;
let accessPin = sessionStorage.getItem('nova-access-pin') || '';
let busy = false;

async function updateServerStatus() {
  try {
    const response = await fetch('./api/health', { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error('server');
    const status = $('#connection');
    status.textContent = data.aiConfigured ? '● AI সার্ভার প্রস্তুত' : '● API key অপেক্ষমাণ';
    status.classList.toggle('online', Boolean(data.aiConfigured));
    $('#apiStatus').textContent = data.aiConfigured
      ? `সার্ভার চালু · ${data.model}${data.accessPinRequired ? ' · PIN সুরক্ষা চালু' : ''}`
      : 'সার্ভার চালু, কিন্তু API key যোগ করা হয়নি';
  } catch {
    $('#connection').textContent = navigator.onLine ? '● সার্ভার পাওয়া যাচ্ছে না' : '● অফলাইন মোড';
    $('#connection').classList.remove('online');
    $('#apiStatus').textContent = 'সার্ভারের সঙ্গে সংযোগ নেই';
  }
}
function saveHistory() {
  if ($('#saveChats').checked) localStorage.setItem(CHAT_KEY, JSON.stringify(history.slice(-60)));
}
function speak(text) {
  if (!speakEnabled || !$('#voiceReplies').checked || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'bn-BD'; utterance.rate = 1;
  speechSynthesis.speak(utterance);
}
function addMessage(text, role, remember = true) {
  const bubble = document.createElement('div');
  bubble.className = `bubble ${role === 'user' ? 'user' : 'bot'}`;
  bubble.textContent = String(text);
  chat.appendChild(bubble); chat.scrollTop = chat.scrollHeight;
  if (remember) {
    history.push({ role: role === 'user' ? 'user' : 'assistant', text: String(text) });
    history = history.slice(-60); saveHistory();
  }
  if (role !== 'user') speak(String(text));
  return bubble;
}
function restoreHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(CHAT_KEY) || '[]');
    history = Array.isArray(saved) ? saved.filter(x => x && typeof x.text === 'string').slice(-60) : [];
  } catch { history = []; }
  history.forEach(item => addMessage(item.text, item.role === 'user' ? 'user' : 'bot', false));
}
function offlineReply(question) {
  const q = question.toLowerCase();
  if (/পরিচয়|কে তুমি|তোমার নাম/.test(q)) return 'আমি পিচ্চি নোভা—তোমার ব্যক্তিগত বাংলা সহকারী।';
  if (/তালিকা|কাজ/.test(q)) return '“আমার কাজ” ট্যাবে গিয়ে কাজ যোগ, সম্পন্ন বা মুছে ফেলতে পারো।';
  if (/সময়|ঘড়ি|তারিখ/.test(q)) return `তোমার ডিভাইসের স্থানীয় সময়: ${new Date().toLocaleString('bn-BD')}`;
  return 'এখন অনলাইন AI উত্তর পাওয়া যাচ্ছে না। ইন্টারনেট, সার্ভার ও API key সংযোগ পরীক্ষা করতে হবে। সংরক্ষিত চ্যাট ও কাজের তালিকা অফলাইনে ব্যবহার করা যাবে।';
}
async function ask(question) {
  if (busy) return;
  busy = true;
  const status = $('#connection'); status.textContent = '● ভাবছি…'; status.classList.remove('online');
  const pending = document.createElement('div'); pending.className = 'bubble bot pending'; pending.textContent = 'একটু অপেক্ষা করো…';
  chat.appendChild(pending); chat.scrollTop = chat.scrollHeight;
  try {
    const response = await fetch('./api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(accessPin ? { 'X-Pichchi-Pin': accessPin } : {}) },
      body: JSON.stringify({ message: question, history: history.slice(0, -1).slice(-10) })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `সার্ভার ত্রুটি (${response.status})`);
    if (typeof data.reply !== 'string' || !data.reply.trim()) throw new Error('AI থেকে উত্তর পাওয়া যায়নি।');
    pending.remove(); addMessage(data.reply, 'bot');
    status.textContent = '● AI সংযুক্ত'; status.classList.add('online');
  } catch (error) {
    pending.remove();
    const message = error.message || 'সংযোগে সমস্যা হয়েছে।';
    addMessage(`${offlineReply(question)}\n\nকারণ: ${message}`, 'bot');
    status.textContent = navigator.onLine ? '● AI সংযোগ নেই' : '● অফলাইন মোড';
  } finally { busy = false; }
}
$('#composer').addEventListener('submit', event => {
  event.preventDefault();
  const question = promptInput.value.trim();
  if (!question || busy) return;
  addMessage(question, 'user'); promptInput.value = ''; ask(question);
});
document.querySelectorAll('.quick button').forEach(button => button.addEventListener('click', () => {
  promptInput.value = button.dataset.msg || ''; $('#composer').requestSubmit();
}));
document.querySelectorAll('.tab').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('.tab, .panel').forEach(element => element.classList.remove('active'));
  button.classList.add('active'); $(`#${button.dataset.tab}`).classList.add('active');
}));
$('#clearChat').addEventListener('click', () => {
  if (!confirm('সব সংরক্ষিত কথোপকথন মুছে ফেলবেন?')) return;
  history = []; localStorage.removeItem(CHAT_KEY); chat.replaceChildren();
  addMessage('চ্যাট পরিষ্কার করা হয়েছে। কীভাবে সাহায্য করতে পারি?', 'bot');
});
$('#speakToggle').addEventListener('click', () => {
  speakEnabled = !speakEnabled; localStorage.setItem('nova-voice', String(speakEnabled));
  $('#speakToggle').textContent = speakEnabled ? '🔊 উত্তর পড়ে শোনাবে' : '🔇 ভয়েস বন্ধ';
  if (!speakEnabled && 'speechSynthesis' in window) speechSynthesis.cancel();
});
$('#voiceReplies').checked = localStorage.getItem('nova-voice-replies') !== 'false';
$('#voiceReplies').addEventListener('change', event => localStorage.setItem('nova-voice-replies', String(event.target.checked)));
$('#saveChats').checked = localStorage.getItem('nova-save') !== 'false';
$('#saveChats').addEventListener('change', event => {
  localStorage.setItem('nova-save', String(event.target.checked));
  if (!event.target.checked) localStorage.removeItem(CHAT_KEY); else saveHistory();
});
$('#accessPin').value = accessPin;
$('#savePin').addEventListener('click', () => {
  accessPin = $('#accessPin').value.trim();
  if (accessPin) sessionStorage.setItem('nova-access-pin', accessPin); else sessionStorage.removeItem('nova-access-pin');
  addMessage(accessPin ? 'অ্যাক্সেস PIN এই সেশনের জন্য সংরক্ষণ করা হয়েছে।' : 'অ্যাক্সেস PIN সরানো হয়েছে।', 'bot');
});
let tasks = [];
try { const saved = JSON.parse(localStorage.getItem(TASK_KEY) || '[]'); tasks = Array.isArray(saved) ? saved : []; } catch { tasks = []; }
function renderTasks() {
  const list = $('#taskList'); list.replaceChildren();
  tasks.forEach((task, index) => {
    const item = document.createElement('li'); item.className = task.done ? 'done' : '';
    const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.checked = Boolean(task.done); checkbox.setAttribute('aria-label', 'কাজ সম্পন্ন');
    checkbox.addEventListener('change', () => { tasks[index].done = checkbox.checked; saveTasks(); });
    const label = document.createElement('span'); label.textContent = task.text;
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'মুছুন';
    remove.addEventListener('click', () => { tasks.splice(index, 1); saveTasks(); });
    item.append(checkbox, label, remove); list.append(item);
  });
}
function saveTasks() { localStorage.setItem(TASK_KEY, JSON.stringify(tasks)); renderTasks(); }
$('#taskForm').addEventListener('submit', event => {
  event.preventDefault(); const value = $('#taskInput').value.trim(); if (!value) return;
  tasks.push({ text: value, done: false, createdAt: new Date().toISOString() }); $('#taskInput').value = ''; saveTasks();
});
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRecognition) {
  const recognition = new SpeechRecognition(); recognition.lang = 'bn-BD'; recognition.interimResults = false; recognition.maxAlternatives = 1;
  $('#mic').addEventListener('click', () => { try { recognition.start(); $('#mic').classList.add('listening'); } catch { addMessage('মাইক্রোফোন চালু করা যাচ্ছে না। আবার চেষ্টা করো।', 'bot'); } });
  recognition.onresult = event => { promptInput.value = event.results[0][0].transcript; $('#composer').requestSubmit(); };
  recognition.onerror = () => addMessage('ভয়েস বুঝতে সমস্যা হয়েছে। মাইক্রোফোনের অনুমতি পরীক্ষা করো।', 'bot');
  recognition.onend = () => $('#mic').classList.remove('listening');
} else $('#mic').addEventListener('click', () => addMessage('এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়। কিবোর্ড ব্যবহার করো।', 'bot'));
$('#exportChat').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ app: 'Pichchi Nova', exportedAt: new Date().toISOString(), history, tasks }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob); const link = document.createElement('a');
  link.href = url; link.download = 'pichchi-nova-backup.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
});
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; $('#installApp').hidden = false; });
$('#installApp').addEventListener('click', async () => {
  if (!installPrompt) { addMessage('iPhone: Safari-এর Share মেনু থেকে Add to Home Screen নির্বাচন করো। Android: Chrome-এর মেনু থেকে Install app নির্বাচন করো।', 'bot'); return; }
  installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null;
});
window.addEventListener('online', updateServerStatus);
window.addEventListener('offline', () => { $('#connection').textContent = '● অফলাইন মোড'; $('#connection').classList.remove('online'); });
restoreHistory(); renderTasks();
$('#speakToggle').textContent = speakEnabled ? '🔊 উত্তর পড়ে শোনাবে' : '🔇 ভয়েস বন্ধ';
updateServerStatus();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
