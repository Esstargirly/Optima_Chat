const chatBody = document.querySelector(".chat-body");
const messageInput = document.querySelector(".msg-input");
const sendMessageBtn = document.querySelector("#send");
const chatForm = document.querySelector(".chat-form");
const fileInput = document.querySelector("#file-input");
const fileUpload = document.querySelector(".file-upload");
const fileCancelBtn = document.querySelector("#file-cancel");
const revisionToggle = document.getElementById("revision-toggle");
const modeSelector = document.getElementById("mode-selector");
const topicInput = document.getElementById("topic-input");

const userData = {
    message: null,
    file: {
        data: null,
        mime_type: null
    }
}
const chatHistory = [];
const initialInputHeight = messageInput.scrollHeight;

//create message element with dynamic classes and return it
const createMessageElement = (content, ...classes) => {
    const div = document.createElement("div");
    div.classList.add("message", ...classes);
    div.innerHTML = content;
    return div;
}

// Build a fresh system prompt based on current UI state
const buildSystemPrompt = () => {
    const mode = modeSelector ? modeSelector.value : "qa";
    const topic = topicInput ? topicInput.value.trim() : "";
    let prompt = `You are a helpful academic assistant for Computer Science students.\nCurrent course: ${currentCourse || "general"}.\n`;

    if (mode === "revision") {
        prompt += "Please act as a revision tutor and summarize key points.\n";
    } else if (mode === "explain" && topic) {
        prompt += `Explain the topic "${topic}" clearly and concisely.\n`;
    } else if (mode === "topics") {
        prompt += "List the main topics covered in this course.\n";
    }

    prompt += "Answer the student's question in a clear, concise, student-friendly way.";
    return prompt;
}

//Generate bot response using APi
const generateBotResponse = async(incomingMessageDiv) => {
   const messageElement = incomingMessageDiv.querySelector(".msg-text");

   const content = [
    {type: "text", text: userData.message}
   ];

   if (userData.file.data) {
    content.push ({
        type: "image_url",
        image_url: {
            url: `data:${userData.file.mime_type};base64,${userData.file.data}`
        }
    });
   }

   //save user message
   chatHistory.push({
    role: "user",
    content: content
   });

    try{
        // Build messages to send: fresh system prompt + conversation history
        const messagesForApi = [
            { role: "system", content: [{ type: "text", text: buildSystemPrompt() }] },
            ...chatHistory
        ];

        //fetch bot reponse from Api
        const response = await fetch ("http://localhost:3000/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                messages: messagesForApi
            })
        });

        const data = await response.json();
        if (!response.ok) 
            throw new Error (data.error || "Unknown error");

        //extracting and displaying bot response as formatted HTML
        const apiResponseText = data.reply.trim();
        messageElement.innerHTML = marked.parse(apiResponseText);

       //save bot response (raw text for conversation history)
       chatHistory.push({
        role: "assistant",
        content: [{type: "text", text: apiResponseText}]
       });

    } catch (error){
        //handle api response error
       //console.log(error);
       messageElement.innerText = error.message;
       messageElement.style.color = "red";
       //messageElement.textContent = "Error getting response";
    } finally{
        userData.file = {};
        incomingMessageDiv.classList.remove("think");
        chatBody.scrollTo({top: chatBody.scrollHeight, behavior: "smooth"});
    }
}

//handle user outgoing message
const handleOutgoingMessage = (e) => {
    e.preventDefault();
    userData.message = messageInput.value.trim(); 
    messageInput.value = "";
    fileUpload.classList.remove("file-uploaded");
    messageInput.dispatchEvent(new Event ("input"));

    //create and display user message
    const messageContent = `<div class="msg-text"></div>
                                    ${userData.file.data ? `<img src="data:${userData.file.mime_type};base64, ${userData.file.data}" class="attachment"/>`: ""}`;
   const outgoingMessageDiv = createMessageElement(messageContent, "user-msg");
   outgoingMessageDiv.querySelector(".msg-text").textContent = userData.message;
   chatBody.appendChild(outgoingMessageDiv);
   chatBody.scrollTo({top: chatBody.scrollHeight, behavior: "smooth"});

   //simulate bot response with thinking indicator
   setTimeout (() => {
    const messageContent = `<img src="./Images/chatimage.png" class="avatar" alt="" width="50px" height="50px">
                <div class="msg-text">
                    <div class="thinking">
                        <div class="dot"></div>
                        <div class="dot"></div>
                        <div class="dot"></div>
                    </div>
                </div>`;

    const incomingMessageDiv = createMessageElement(messageContent, "bot-msg", "think");
    chatBody.appendChild(incomingMessageDiv);
    chatBody.scrollTo({top: chatBody.scrollHeight, behavior: "smooth"});
    generateBotResponse(incomingMessageDiv);
   }, 600)
}

//handle enter key press for sending messages
messageInput.addEventListener("keydown", (e) => {
    const userMessage = e.target.value.trim();
    if (!userMessage) return;
    if (e.key === "Enter" && !e.shiftKey && window.innerWidth > 768) {
        handleOutgoingMessage(e);
    }
});

//adjust input height when it's big
messageInput.addEventListener("input", () => {
    messageInput.style.height = `${initialInputHeight}px`;
    messageInput.style.height = `${messageInput.scrollHeight}px`;
    document.querySelector(".chat-form").style.borderRadius = messageInput.scrollHeight > 
    initialInputHeight ? "15px" : "32px";
});


//handle file input change and preview
fileInput.addEventListener("change", () =>{
    const file =fileInput.files[0];
    if (!file) return;

    //console.log(file);
    const reader = new FileReader();
    reader.onload = (e) => {
        fileUpload.querySelector("img").src = e.target.result;
        fileUpload.classList.add("file-uploaded")
        const based64String = e.target.result.split(",") [1];

        //store file data in userdata
        userData.file =  {
            data: based64String,
            mime_type: file.type
        }
        //console.log(userData);
        fileInput.value = "";
    }

    reader.readAsDataURL(file);
});

//cancel file upload
fileCancelBtn.addEventListener("click", () => {
    userData.file = {};
    fileUpload.classList.remove("file-uploaded")
});

//initalizing emoji picker and selection
const picker = new EmojiMart.Picker({
    theme: "light",
    skinTonePosition: "none",
    previewPosition: "none",
    onEmojiSelect: (emoji) => {
        const {selectionStart: start, selectionEnd: end} = messageInput;
        messageInput.setRangeText(emoji.native, start, end, "end");
        messageInput.focus();
    },
    onClickOutside: (e) => {
        if (e.target.id === "emoji-picker") {
            document.body.classList.toggle("show-emoji-picker");
        } else{
            document.body.classList.remove("show-emoji-picker");
        }
    }
});
    document.querySelector(".chat-form").appendChild(picker);

//sendMessageBtn.addEventListener("submit", (e) => handleOutgoingMessage (e));
chatForm.addEventListener("submit", (e) => {
    handleOutgoingMessage(e);
} );
document.querySelector("#file").addEventListener("click", () => fileInput.click())

// --- Course Selector ---
const courseSelector = document.getElementById("course-selector");
const currentCourseLabel = document.querySelector(".current-course");
let currentCourse = courseSelector.value;

courseSelector.addEventListener("change", (e) => {
    currentCourse = e.target.value;
    if (currentCourseLabel) {
        currentCourseLabel.innerText = `Current Course: ${currentCourse}`;
    }
});

// --- Suggested Prompts ---
document.querySelectorAll(".prompt-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        messageInput.value = btn.innerText;
        handleOutgoingMessage(new Event('submit'));
    });
});

// --- Materials Button ---
const materialsBtn = document.getElementById("materials-btn");
if (materialsBtn) {
    materialsBtn.addEventListener("click", () => {
        alert(`Materials for ${currentCourse}:\n- Lecture Notes PDF\n- Recommended Book\n- Online resources`);
    });
}