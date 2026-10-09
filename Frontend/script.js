const chatBody = document.querySelector(".chat-body");
const messageInput = document.querySelector(".msg-input");
const chatForm = document.querySelector(".chat-form");
const fileInput = document.querySelector("#file-input");
const fileUpload = document.querySelector(".file-upload");
const fileCancelBtn = document.querySelector("#file-cancel");
const courseSelect = document.querySelector("#course-select");
const modeSelect = document.querySelector("#mode-select");
const modeDesc = document.querySelector("#mode-desc");

// relative URLs, so it works wherever the server is running
const CHAT_URL = "/chat";
const COURSES_URL = "/courses";
// only send the most recent messages so requests don't keep growing
const MAX_HISTORY = 20;

let attachedFile = null; // { data, mime_type }
let isWaiting = false;   // blocks sending while the bot is still replying
const chatHistory = [];
const initialInputHeight = messageInput.scrollHeight;

const scrollToBottom = () => {
    chatBody.scrollTo({ top: chatBody.scrollHeight, behavior: "smooth" });
};

// create message element with dynamic classes and return it
const createMessageElement = (content, ...classes) => {
    const div = document.createElement("div");
    div.classList.add("message", ...classes);
    div.innerHTML = content;
    return div;
};

// last few messages only, and always starting with a user message
const getRecentHistory = () => {
    const recent = chatHistory.slice(-MAX_HISTORY);
    while (recent.length && recent[0].role !== "user") recent.shift();
    return recent;
};

// get the bot's reply from the server
const generateBotResponse = async (incomingMessageDiv, message, file) => {
    const messageElement = incomingMessageDiv.querySelector(".msg-text");

    const content = [{ type: "text", text: message }];
    if (file) {
        content.push({
            type: "image_url",
            image_url: { url: `data:${file.mime_type};base64,${file.data}` }
        });
    }

    // save user message
    chatHistory.push({ role: "user", content });

    try {
        const response = await fetch(CHAT_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                messages: getRecentHistory(),
                course: courseSelect ? courseSelect.value : "",
                mode: modeSelect ? modeSelect.value : "general"
            })
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unknown error");

        // remove **bold** markers and show the reply as plain text
        const apiResponseText = data.reply.replace(/\*\*(.*?)\*\*/g, "$1").trim();
        messageElement.style.whiteSpace = "pre-wrap";
        messageElement.textContent = apiResponseText;

        // save bot response
        chatHistory.push({
            role: "assistant",
            content: [{ type: "text", text: apiResponseText }]
        });
    } catch (error) {
        // the user message got no reply, so take it out of the history
        chatHistory.pop();
        messageElement.textContent = error.message;
        messageElement.style.color = "red";
    } finally {
        isWaiting = false;
        incomingMessageDiv.classList.remove("think");
        scrollToBottom();
    }
};

// handle user outgoing message
const handleOutgoingMessage = (e) => {
    e.preventDefault();
    if (isWaiting) return;

    const message = messageInput.value.trim();
    if (!message) return;

    // take the attached file (if any) and clear it for the next message
    const file = attachedFile;
    attachedFile = null;
    isWaiting = true;

    messageInput.value = "";
    fileUpload.classList.remove("file-uploaded");
    messageInput.dispatchEvent(new Event("input"));

    // create and display user message
    const messageContent = `<div class="msg-text"></div>
        ${file ? `<img src="data:${file.mime_type};base64,${file.data}" class="attachment"/>` : ""}`;
    const outgoingMessageDiv = createMessageElement(messageContent, "user-msg");
    outgoingMessageDiv.querySelector(".msg-text").textContent = message;
    chatBody.appendChild(outgoingMessageDiv);
    scrollToBottom();

    // show the thinking dots, then ask the server
    setTimeout(() => {
        const thinkingContent = `<img src="./Images/chatimage.png" class="avatar" alt="" width="50px" height="50px">
            <div class="msg-text">
                <div class="thinking">
                    <div class="dot"></div>
                    <div class="dot"></div>
                    <div class="dot"></div>
                </div>
            </div>`;

        const incomingMessageDiv = createMessageElement(thinkingContent, "bot-msg", "think");
        chatBody.appendChild(incomingMessageDiv);
        scrollToBottom();
        generateBotResponse(incomingMessageDiv, message, file);
    }, 600);
};

// Enter sends on desktop, Shift+Enter makes a new line
messageInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && window.innerWidth > 768) {
        e.preventDefault();
        if (messageInput.value.trim()) handleOutgoingMessage(e);
    }
});

// grow the input as the message gets longer
messageInput.addEventListener("input", () => {
    messageInput.style.height = `${initialInputHeight}px`;
    messageInput.style.height = `${messageInput.scrollHeight}px`;
    chatForm.style.borderRadius =
        messageInput.scrollHeight > initialInputHeight ? "15px" : "32px";
});

// handle file input change and preview
fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        fileUpload.querySelector("img").src = e.target.result;
        fileUpload.classList.add("file-uploaded");

        attachedFile = {
            data: e.target.result.split(",")[1],
            mime_type: file.type
        };
        fileInput.value = "";
    };
    reader.readAsDataURL(file);
});

// cancel file upload
fileCancelBtn.addEventListener("click", () => {
    attachedFile = null;
    fileUpload.classList.remove("file-uploaded");
});

// load the course list from the backend
// if it works, it replaces the fallback list written in chat.html
async function loadCourses() {
    if (!courseSelect) return;
    try {
        const res = await fetch(COURSES_URL);
        if (!res.ok) throw new Error("Bad response");
        const files = await res.json();
        if (!Array.isArray(files) || files.length === 0) return;

        // keep the first "Select course" option, remove the rest
        while (courseSelect.options.length > 1) courseSelect.remove(1);

        files.forEach((f) => {
            const opt = document.createElement("option");
            opt.value = f;
            opt.textContent = f.replace(/\.pdf$/i, "");
            courseSelect.appendChild(opt);
        });
    } catch (err) {
        console.error("Could not load courses, using the list in chat.html:", err);
    }
}
loadCourses();

// emoji picker
const picker = new EmojiMart.Picker({
    theme: "light",
    skinTonePosition: "none",
    previewPosition: "none",
    onEmojiSelect: (emoji) => {
        const { selectionStart: start, selectionEnd: end } = messageInput;
        messageInput.setRangeText(emoji.native, start, end, "end");
        messageInput.focus();
    },
    onClickOutside: (e) => {
        if (e.target.id === "emoji-picker") {
            document.body.classList.toggle("show-emoji-picker");
        } else {
            document.body.classList.remove("show-emoji-picker");
        }
    }
});
chatForm.appendChild(picker);

chatForm.addEventListener("submit", handleOutgoingMessage);
document.querySelector("#file").addEventListener("click", () => fileInput.click());

// update mode description text when user changes the mode
const MODE_DESCRIPTIONS = {
    general: "Mode: General — answer using course material when available.",
    revision: "Mode: Revision — short summary, then explanation and a few self-test questions.",
    topics: "Mode: List Topics — list main topics and subtopics found or inferred from the material.",
    explain: "Mode: Explain Topic — step-by-step explanation with examples and short code snippets where appropriate."
};

function refreshModeDesc() {
    if (!modeDesc || !modeSelect) return;
    const key = (modeSelect.value || "general").toLowerCase();
    modeDesc.textContent = MODE_DESCRIPTIONS[key] || MODE_DESCRIPTIONS.general;
}

if (modeSelect) modeSelect.addEventListener("change", refreshModeDesc);
refreshModeDesc();