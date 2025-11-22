const form = document.getElementById("chat-form");
const input = document.getElementById("user-input");
const chatBox = document.getElementById("chat-box");
const sendBtn = document.getElementById("send-btn");
const typingIndicator = document.getElementById("typing-indicator");
const clearChatBtn = document.getElementById("clear-chat");
const charCounter = document.getElementById("char-counter");
const status = document.getElementById("status");
const errorModal = document.getElementById("error-modal");
const closeErrorModal = document.getElementById("close-error-modal");
const retryBtn = document.getElementById("retry-btn");
const errorMessage = document.getElementById("error-message");

const API_ENDPOINT = "http://localhost:3000/chat-v2";
const MAX_RETRIES = 3;
let retryCount = 0;
let currentUserMessage = "";
let conversationHistory = [];

document.addEventListener("DOMContentLoaded", function () {
  initializeApp();
});

function initializeApp() {
  setupEventListeners();
  setupTextareaAutoResize();
  checkServerStatus();

  form.addEventListener("submit", async function (e) {
    e.preventDefault();

    const userMessage = input.value.trim();
    if (!userMessage) return;

    const welcomeMessage = document.querySelector(".welcome-message");
    if (welcomeMessage && !welcomeMessage.classList.contains("hidden")) {
      welcomeMessage.classList.add("fade-out");
    }

    currentUserMessage = userMessage;
    appendMessage("user", userMessage);

    conversationHistory.push({
      role: "user",
      content: userMessage,
    });

    input.value = "";
    updateCharCounter();
    updateSendButton();
    resizeTextarea();

    showTypingIndicator();

    try {
      const response = await sendMessageToGemini(userMessage);
      hideTypingIndicator();
      appendMessage("bot", response);

      conversationHistory.push({
        role: "assistant",
        content: response,
      });

      retryCount = 0;
    } catch (error) {
      hideTypingIndicator();
      handleError(error);
    }
  });
}

function setupEventListeners() {
  input.addEventListener("input", function () {
    updateCharCounter();
    updateSendButton();
    resizeTextarea();
  });

  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (input.value.trim()) {
        form.dispatchEvent(new Event("submit"));
      }
    }
  });

  clearChatBtn.addEventListener("click", clearChat);

  closeErrorModal.addEventListener("click", hideErrorModal);
  retryBtn.addEventListener("click", retryLastMessage);

  document.addEventListener("click", function (e) {
    if (e.target.classList.contains("prompt-suggestion")) {
      const prompt = e.target.dataset.prompt;
      input.value = prompt;
      updateCharCounter();
      updateSendButton();
      resizeTextarea();
      input.focus();
    }
  });

  errorModal.addEventListener("click", function (e) {
    if (e.target === errorModal) {
      hideErrorModal();
    }
  });
}

function setupTextareaAutoResize() {
  input.addEventListener("input", resizeTextarea);
}

function resizeTextarea() {
  input.style.height = "auto";
  const maxHeight = 120;
  const newHeight = Math.min(input.scrollHeight, maxHeight);
  input.style.height = newHeight + "px";

  if (input.scrollHeight > maxHeight) {
    input.style.overflowY = "auto";
  } else {
    input.style.overflowY = "hidden";
  }
}

function updateCharCounter() {
  const count = input.value.length;
  charCounter.textContent = `${count}/2000`;

  if (count > 1800) {
    charCounter.style.color = "#e74c3c";
  } else if (count > 1500) {
    charCounter.style.color = "#f39c12";
  } else {
    charCounter.style.color = "#95a5a6";
  }
}

function updateSendButton() {
  const hasText = input.value.trim().length > 0;
  sendBtn.disabled = !hasText;
  sendBtn.classList.toggle("active", hasText);
}

async function sendMessageToGemini(message) {
  try {
    setStatus("Thinking...", "thinking");

    const response = await fetch(API_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: message,
        history: conversationHistory.slice(-10),
        timestamp: new Date().toISOString(),
      }),
    });

    if (!response.ok) {
      throw new Error(
        `Server returned ${response.status}: ${response.statusText}`
      );
    }

    const data = await response.json();
    setStatus("Online", "online");

    let rawResponse = "";
    if (data.reply) {
      rawResponse = data.reply;
    } else if (data.response) {
      rawResponse = data.response;
    } else if (data.text) {
      rawResponse = data.text;
    } else if (data.message) {
      rawResponse = data.message;
    } else if (typeof data === "string") {
      rawResponse = data;
    } else {
      throw new Error("Invalid response format from server");
    }

    return formatGeminiResponse(rawResponse);
  } catch (error) {
    setStatus("Error", "error");
    console.error("Error sending message to Gemini:", error);
    throw error;
  }
}

function formatGeminiResponse(text) {
  let formatted = text.trim();

  formatted = formatted.replace(
    /\*\*\*([^*]+)\*\*\*/g,
    '<strong class="highlight">$1</strong>'
  );
  formatted = formatted.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  formatted = formatted.replace(/\*([^*]+)\*/g, "<em>$1</em>");

  formatted = formatted.replace(
    /(\d+\.\s)([^\n]+)/g,
    '<div class="list-item"><span class="list-number">$1</span>$2</div>'
  );

  formatted = formatted.replace(
    /^[\s]*[-•]\s*(.+)$/gm,
    '<div class="bullet-item"><span class="bullet">•</span>$1</div>'
  );

  const paragraphs = formatted.split(/\n\s*\n/);
  formatted = paragraphs
    .map((para) => {
      para = para.trim();
      if (
        para.includes('<div class="list-item">') ||
        para.includes('<div class="bullet-item">')
      ) {
        return para;
      }
      return para ? `<p>${para.replace(/\n/g, "<br>")}</p>` : "";
    })
    .filter((para) => para)
    .join("");

  return formatted;
}

function appendMessage(sender, text) {
  const messageContainer = document.createElement("div");
  messageContainer.classList.add("message-container", sender);

  const previousMessage = chatBox.lastElementChild;
  const isPreviousTypingIndicator =
    previousMessage && previousMessage.classList.contains("typing-indicator");
  const actualPreviousMessage = isPreviousTypingIndicator
    ? previousMessage.previousElementSibling
    : previousMessage;

  if (
    actualPreviousMessage &&
    actualPreviousMessage.classList.contains("message-container") &&
    actualPreviousMessage.classList.contains(sender)
  ) {
    messageContainer.classList.add("same-sender");
  }

  const message = document.createElement("div");
  message.classList.add("message", sender);

  if (sender === "bot") {
    const avatar = document.createElement("div");
    avatar.classList.add("message-avatar");
    avatar.innerHTML = '<i class="fas fa-robot"></i>';
    messageContainer.appendChild(avatar);

    const content = document.createElement("div");
    content.classList.add("message-content");

    const textElement = document.createElement("div");
    textElement.classList.add("message-text");
    textElement.innerHTML = text;

    const timestamp = document.createElement("div");
    timestamp.classList.add("message-timestamp");
    timestamp.textContent = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    content.appendChild(textElement);
    content.appendChild(timestamp);
    message.appendChild(content);
  } else {
    const content = document.createElement("div");
    content.classList.add("message-content");

    const textElement = document.createElement("div");
    textElement.classList.add("message-text");
    textElement.textContent = text;

    const timestamp = document.createElement("div");
    timestamp.classList.add("message-timestamp");
    timestamp.textContent = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    content.appendChild(textElement);
    content.appendChild(timestamp);
    message.appendChild(content);
  }

  messageContainer.appendChild(message);
  chatBox.appendChild(messageContainer);

  setTimeout(() => {
    chatBox.scrollTop = chatBox.scrollHeight;
  }, 100);

  setTimeout(() => {
    messageContainer.classList.add("animate-in");
  }, 50);
}

function showTypingIndicator() {
  typingIndicator.classList.remove("hidden");
  setTimeout(() => {
    chatBox.scrollTop = chatBox.scrollHeight;
  }, 100);
}

function hideTypingIndicator() {
  typingIndicator.classList.add("hidden");
}

function clearChat() {
  if (confirm("Are you sure you want to clear the chat history?")) {
    chatBox.innerHTML = "";
    conversationHistory = [];
    addWelcomeMessage();
  }
}

function addWelcomeMessage() {
  const welcomeMessage = document.createElement("div");
  welcomeMessage.className = "welcome-message";
  welcomeMessage.innerHTML = `
    <div class="bot-avatar-large">
      <i class="fas fa-robot"></i>
    </div>
    <h2>Welcome to Gemini AI Assistant!</h2>
    <p>I'm here to help you with any questions or tasks. Feel free to ask me anything!</p>
    <div class="suggested-prompts">
      <button class="prompt-suggestion" data-prompt="What can you help me with?">What can you help me with?</button>
      <button class="prompt-suggestion" data-prompt="Tell me a joke">Tell me a joke</button>
      <button class="prompt-suggestion" data-prompt="Help me write a story">Help me write a story</button>
    </div>
  `;
  chatBox.appendChild(welcomeMessage);
}

function setStatus(text, type) {
  status.textContent = text;
  status.className = `status ${type}`;
}

async function checkServerStatus() {
  try {
    const response = await fetch(API_ENDPOINT, {
      method: "HEAD",
    });

    if (response.ok || response.status === 405) {
      setStatus("Online", "online");
    } else {
      setStatus("Server Unavailable", "error");
    }
  } catch (error) {
    setStatus("Server Unavailable", "error");
  }
}

function handleError(error) {
  let message = "An unexpected error occurred. Please try again.";

  if (error.message.includes("Failed to fetch")) {
    message =
      "Unable to connect to the AI service. Please check if the backend server is running.";
  } else if (error.message.includes("500")) {
    message = "The AI service encountered an internal error. Please try again.";
  } else if (error.message.includes("429")) {
    message = "Too many requests. Please wait a moment before trying again.";
  } else if (error.message.includes("400")) {
    message = "Invalid request format. Please try rephrasing your message.";
  }

  errorMessage.textContent = message;
  showErrorModal();
}

function showErrorModal() {
  errorModal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function hideErrorModal() {
  errorModal.classList.add("hidden");
  document.body.style.overflow = "auto";
}

async function retryLastMessage() {
  if (currentUserMessage && retryCount < MAX_RETRIES) {
    retryCount++;
    hideErrorModal();
    showTypingIndicator();

    try {
      const response = await sendMessageToGemini(currentUserMessage);
      hideTypingIndicator();
      appendMessage("bot", response);
      retryCount = 0;
    } catch (error) {
      hideTypingIndicator();
      if (retryCount >= MAX_RETRIES) {
        handleError(
          new Error(
            "Maximum retry attempts reached. Please check your connection and try again."
          )
        );
      } else {
        handleError(error);
      }
    }
  } else {
    hideErrorModal();
  }
}
