
"use strict";

/* ======================================
   FLASHLEARN - PROFESSIONAL APPLICATION
====================================== */

const STORAGE_KEY = "flashlearn_data_v1";

const defaultCards = [
    {
        id: 1,
        question: "What is HTML?",
        answer: "HTML is the standard markup language used to structure web pages.",
        reviewed: false
    },
    {
        id: 2,
        question: "What is CSS?",
        answer: "CSS is used to style and design web pages.",
        reviewed: false
    },
    {
        id: 3,
        question: "What is JavaScript?",
        answer: "JavaScript is a programming language used to add interactivity to websites.",
        reviewed: false
    },
    {
        id: 4,
        question: "What is a variable?",
        answer: "A variable stores data that can be used in a program.",
        reviewed: false
    },
    {
        id: 5,
        question: "What is a function?",
        answer: "A function is a reusable block of code that performs a specific task.",
        reviewed: false
    }
];

/* DATA STORAGE */

function loadData() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);

        if (saved === null) {
            return {
                cards: defaultCards.map(card => ({ ...card })),
                bestScore: 0,
                attempts: 0
            };
        }

        const data = JSON.parse(saved);

        if (
            !data ||
            !Array.isArray(data.cards) ||
            typeof data.bestScore !== "number" ||
            typeof data.attempts !== "number" ||
            !data.cards.every(card =>
                card &&
                Number.isInteger(card.id) &&
                typeof card.question === "string" &&
                typeof card.answer === "string" &&
                typeof card.reviewed === "boolean"
            )
        ) {
            throw new Error("Invalid saved data");
        }

        return data;

    } catch (error) {
        console.error("Storage loading error:", error);

        return {
            cards: defaultCards.map(card => ({ ...card })),
            bestScore: 0,
            attempts: 0
        };
    }
}

let appData = loadData();
let flashcards = appData.cards;
let bestScore = appData.bestScore;
let attempts = appData.attempts;

let currentIndex = 0;
let answerVisible = false;
let editingId = null;

let quizCards = [];
let quizIndex = 0;
let quizScore = 0;
let quizAnswered = false;

let toastTimer;

/* DOM ELEMENTS */

const $ = id => document.getElementById(id);

const views = {
    dashboard: $("dashboard-view"),
    study: $("study-view"),
    quiz: $("quiz-view")
};

const modal = $("card-modal");
const form = $("card-form");
const questionInput = $("question-input");
const answerInput = $("answer-input");
const searchInput = $("search-input");

/* HELPERS */

function saveData() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            cards: flashcards,
            bestScore,
            attempts
        }));

        return true;

    } catch (error) {
        console.error("Saving error:", error);
        showToast("Unable to save data. Check browser storage.");
        return false;
    }
}

function showToast(message) {
    const toast = $("toast");

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2500);
}

function escapeHTML(text) {
    return String(text).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function normalizeAnswer(text) {
    return text
        .toLowerCase()
        .trim()
        .replace(/[^\p{L}\p{N}\s]/gu, "")
        .replace(/\s+/g, " ");
}

function shuffleArray(array) {
    const result = [...array];

    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
}

/* NAVIGATION */

function navigate(viewName) {
    if (!views[viewName]) return;

    Object.keys(views).forEach(name => {
        views[name].classList.toggle(
            "hidden",
            name !== viewName
        );
    });

    document.querySelectorAll(".nav-btn").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.view === viewName
        );
    });

    const titles = {
        dashboard: "Dashboard",
        study: "My Flashcards",
        quiz: "Quiz Mode"
    };

    $("page-title").textContent = titles[viewName];

    if (viewName === "dashboard") {
        renderDashboard();
    }

    if (viewName === "study") {
        renderStudy();
    }

    if (viewName === "quiz") {
        renderQuizStats();
    }
}

document.querySelectorAll("[data-view]").forEach(button => {
    button.addEventListener("click", () => {
        navigate(button.dataset.view);
    });
});

document.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => {
        navigate(button.dataset.go);
    });
});

/* DASHBOARD */

function renderDashboard() {
    const total = flashcards.length;

    const reviewed = flashcards.filter(
        card => card.reviewed
    ).length;

    const percentage = total
        ? Math.round((reviewed / total) * 100)
        : 0;

    $("total-stat").textContent = total;
    $("reviewed-stat").textContent = reviewed;
    $("best-stat").textContent = bestScore + "%";

    $("progress-percent").textContent = percentage + "%";
    $("progress-bar").style.width = percentage + "%";

    $("progress-description").textContent = total
        ? `${reviewed} out of ${total} cards reviewed.`
        : "Add your first flashcard to begin.";

    const recent = [...flashcards].slice(-5).reverse();

    $("recent-list").innerHTML = recent.length
        ? recent.map(card => `
            <div class="recent-item">
                <div>
                    <strong>${escapeHTML(card.question)}</strong>
                    <small>${card.reviewed ? "Reviewed" : "Not reviewed yet"}</small>
                </div>
                <button class="text-btn" data-study-id="${card.id}">
                    Study →
                </button>
            </div>
        `).join("")
        : '<p class="progress-description">No flashcards yet.</p>';

    document.querySelectorAll("[data-study-id]").forEach(button => {
        button.addEventListener("click", () => {
            const index = flashcards.findIndex(
                card => card.id === Number(button.dataset.studyId)
            );

            if (index !== -1) {
                currentIndex = index;
                answerVisible = false;
                navigate("study");
            }
        });
    });
}

/* FLASHCARD MANAGEMENT */

function getFilteredCards() {
    const term = searchInput.value.trim().toLowerCase();

    return flashcards.filter(card =>
        card.question.toLowerCase().includes(term) ||
        card.answer.toLowerCase().includes(term)
    );
}

function renderStudy() {
    const filtered = getFilteredCards();

    $("card-count").textContent =
        `${filtered.length} of ${flashcards.length} cards`;

    const empty = filtered.length === 0;

    $("study-empty").classList.toggle("hidden", !empty);
    $("flashcard").classList.toggle("hidden", empty);

    if (empty) {
        $("study-counter").textContent = "No cards";
        $("prev-btn").disabled = true;
        $("next-btn").disabled = true;
        $("edit-btn").disabled = true;
        $("delete-btn").disabled = true;
        $("shuffle-btn").disabled = true;
        return;
    }

    if (currentIndex >= filtered.length) {
        currentIndex = 0;
    }

    const card = filtered[currentIndex];

    $("study-counter").textContent =
        `Card ${currentIndex + 1} of ${filtered.length}`;

    $("card-label").textContent =
        answerVisible ? "ANSWER" : "QUESTION";

    $("card-content").textContent =
        answerVisible ? card.answer : card.question;

    $("card-hint").textContent =
        answerVisible
            ? "Click to see question"
            : "Click to reveal answer";

    $("flashcard").setAttribute(
        "aria-label",
        answerVisible
            ? "Hide answer and show question"
            : "Reveal flashcard answer"
    );

    $("prev-btn").disabled = currentIndex === 0;
    $("next-btn").disabled = currentIndex === filtered.length - 1;

    $("edit-btn").disabled = false;
    $("delete-btn").disabled = false;
    $("shuffle-btn").disabled = filtered.length < 2;
}

function animateFlashcard() {
    const card = $("flashcard");

    card.classList.remove("card-flip");

    void card.offsetWidth;

    card.classList.add("card-flip");
}

function openModal(card = null) {
    editingId = card ? card.id : null;

    $("modal-title").textContent =
        card ? "Edit Flashcard" : "Add Flashcard";

    $("save-btn").textContent =
        card ? "Update Flashcard" : "Save Flashcard";

    questionInput.value = card ? card.question : "";
    answerInput.value = card ? card.answer : "";

    modal.classList.remove("hidden");

    questionInput.focus();
}

function closeModal() {
    modal.classList.add("hidden");
    form.reset();
    editingId = null;
}

/* MODAL EVENTS */

$("header-add-btn").addEventListener("click", () => openModal());

$("add-card-btn").addEventListener("click", () => openModal());

$("close-modal").addEventListener("click", closeModal);

$("cancel-btn").addEventListener("click", closeModal);

form.addEventListener("submit", event => {
    event.preventDefault();

    const question = questionInput.value.trim();
    const answer = answerInput.value.trim();

    if (!question || !answer) {
        showToast("Please complete both fields.");
        return;
    }

    const wasEditing = editingId !== null;
    const oldCards = flashcards.map(card => ({ ...card }));

    if (wasEditing) {
        const index = flashcards.findIndex(
            card => card.id === editingId
        );

        if (index === -1) return;

        flashcards[index] = {
            ...flashcards[index],
            question,
            answer
        };

        currentIndex = 0;

    } else {
        const newId = flashcards.length
            ? Math.max(...flashcards.map(card => card.id)) + 1
            : 1;

        flashcards.push({
            id: newId,
            question,
            answer,
            reviewed: false
        });

        currentIndex = flashcards.length - 1;
    }

    if (!saveData()) {
        flashcards = oldCards;
        return;
    }

    answerVisible = false;

    closeModal();

    renderStudy();
    renderDashboard();

    showToast(
        wasEditing
            ? "Flashcard updated!"
            : "Flashcard added!"
    );
});

/* REVEAL ANSWER */

$("flashcard").addEventListener("click", () => {
    const filtered = getFilteredCards();

    if (!filtered.length) return;

    answerVisible = !answerVisible;

    if (answerVisible) {
        const card = filtered[currentIndex];

        const original = flashcards.find(
            item => item.id === card.id
        );

        if (original && !original.reviewed) {
            original.reviewed = true;

            if (!saveData()) {
                original.reviewed = false;
            } else {
                renderDashboard();
            }
        }
    }

    renderStudy();
    animateFlashcard();
});

/* PREVIOUS AND NEXT */

$("prev-btn").addEventListener("click", () => {
    if (currentIndex > 0) {
        currentIndex--;
        answerVisible = false;
        renderStudy();
    }
});

$("next-btn").addEventListener("click", () => {
    if (currentIndex < getFilteredCards().length - 1) {
        currentIndex++;
        answerVisible = false;
        renderStudy();
    }
});

/* EDIT CARD */

$("edit-btn").addEventListener("click", () => {
    const card = getFilteredCards()[currentIndex];

    if (card) openModal(card);
});

/* DELETE CARD */

$("delete-btn").addEventListener("click", () => {
    const card = getFilteredCards()[currentIndex];

    if (!card) return;

    if (!confirm("Are you sure you want to delete this flashcard?")) {
        return;
    }

    const oldCards = flashcards.map(item => ({ ...item }));

    flashcards = flashcards.filter(
        item => item.id !== card.id
    );

    if (!saveData()) {
        flashcards = oldCards;
        return;
    }

    currentIndex = Math.max(0, currentIndex - 1);
    answerVisible = false;

    renderStudy();
    renderDashboard();

    showToast("Flashcard deleted.");
});

/* SHUFFLE CARDS */

$("shuffle-btn").addEventListener("click", () => {
    const filtered = getFilteredCards();

    if (filtered.length < 2) return;

    const filteredIds = new Set(
        filtered.map(card => card.id)
    );

    const shuffled = shuffleArray(filtered);

    let shuffledIndex = 0;

    const oldCards = [...flashcards];

    flashcards = flashcards.map(card => {
        if (filteredIds.has(card.id)) {
            return shuffled[shuffledIndex++];
        }

        return card;
    });

    if (!saveData()) {
        flashcards = oldCards;
        return;
    }

    currentIndex = 0;
    answerVisible = false;

    renderStudy();
    renderDashboard();

    showToast("Flashcards shuffled!");
});

/* SEARCH */

searchInput.addEventListener("input", () => {
    currentIndex = 0;
    answerVisible = false;
    renderStudy();
});

/* QUIZ MODE */

function startQuiz() {
    if (!flashcards.length) {
        showToast("Add flashcards before starting a quiz.");
        return;
    }

    quizCards = shuffleArray(
        flashcards.map(card => ({ ...card }))
    );

    quizIndex = 0;
    quizScore = 0;
    quizAnswered = false;

    $("quiz-start").classList.add("hidden");
    $("quiz-result").classList.add("hidden");
    $("quiz-question-screen").classList.remove("hidden");

    showQuizQuestion();
}

function showQuizQuestion() {
    const card = quizCards[quizIndex];

    $("quiz-number").textContent =
        `Question ${quizIndex + 1} of ${quizCards.length}`;

    $("quiz-score").textContent =
        `Score: ${quizScore}`;

    $("quiz-question").textContent = card.question;

    $("quiz-answer").value = "";
    $("quiz-answer").disabled = false;

    $("quiz-feedback").textContent = "";
    $("quiz-feedback").className = "";

    $("quiz-progress").style.width =
        `${(quizIndex / quizCards.length) * 100}%`;

    $("check-answer-btn").classList.remove("hidden");
    $("check-answer-btn").disabled = false;

    $("next-question-btn").classList.add("hidden");

    quizAnswered = false;

    $("quiz-answer").focus();
}

function checkQuizAnswer() {
    if (quizAnswered) return;

    const userAnswer = normalizeAnswer(
        $("quiz-answer").value
    );

    if (!userAnswer) {
        $("quiz-feedback").textContent =
            "Please enter your answer.";

        $("quiz-feedback").className = "incorrect";
        return;
    }

    const correctAnswer = normalizeAnswer(
        quizCards[quizIndex].answer
    );

    quizAnswered = true;

    $("quiz-answer").disabled = true;
    $("check-answer-btn").classList.add("hidden");

    const correct = userAnswer === correctAnswer;

    if (correct) {
        quizScore++;

        $("quiz-feedback").textContent =
            "Correct answer! Excellent! 🎉";

        $("quiz-feedback").className = "correct";

    } else {
        $("quiz-feedback").textContent =
            `Incorrect. Correct answer: ${quizCards[quizIndex].answer}`;

        $("quiz-feedback").className = "incorrect";
    }

    $("quiz-score").textContent =
        `Score: ${quizScore}`;

    $("next-question-btn").classList.remove("hidden");

    $("next-question-btn").textContent =
        quizIndex === quizCards.length - 1
            ? "See Final Result →"
            : "Next Question →";
}

function nextQuizQuestion() {
    if (!quizAnswered) return;

    quizIndex++;

    if (quizIndex < quizCards.length) {
        showQuizQuestion();
    } else {
        finishQuiz();
    }
}

function finishQuiz() {
    const total = quizCards.length;

    const percentage = Math.round(
        (quizScore / total) * 100
    );

    attempts++;

    const oldBestScore = bestScore;
    bestScore = Math.max(bestScore, percentage);

    if (!saveData()) {
        attempts--;
        bestScore = oldBestScore;
    }

    $("quiz-question-screen").classList.add("hidden");
    $("quiz-result").classList.remove("hidden");

    $("quiz-progress").style.width = "100%";

    $("final-score").textContent =
        `${quizScore}/${total} (${percentage}%)`;

    $("final-message").textContent =
        percentage >= 80
            ? "Outstanding performance! 🏆"
            : percentage >= 50
                ? "Good effort! Keep practising."
                : "Keep learning and try again!";

    renderQuizStats();
    renderDashboard();
}

function renderQuizStats() {
    $("attempts-stat").textContent = attempts;
    $("history-best").textContent = bestScore + "%";
}

/* QUIZ BUTTON EVENTS */

$("start-quiz-btn").addEventListener("click", startQuiz);

$("check-answer-btn").addEventListener(
    "click",
    checkQuizAnswer
);

$("next-question-btn").addEventListener(
    "click",
    nextQuizQuestion
);

$("restart-quiz-btn").addEventListener(
    "click",
    startQuiz
);

/* KEYBOARD ACCESSIBILITY */

document.addEventListener("keydown", event => {
    if (
        event.key === "Escape" &&
        !modal.classList.contains("hidden")
    ) {
        closeModal();
    }

    if (
        event.key === "Enter" &&
        document.activeElement === $("quiz-answer") &&
        !$("check-answer-btn").classList.contains("hidden")
    ) {
        event.preventDefault();
        checkQuizAnswer();
    }

    const activeElement = document.activeElement;

    const typing = ["INPUT", "TEXTAREA"].includes(
        activeElement.tagName
    );

    if (
        event.key === "ArrowRight" &&
        !views.study.classList.contains("hidden") &&
        modal.classList.contains("hidden") &&
        !typing
    ) {
        $("next-btn").click();
    }

    if (
        event.key === "ArrowLeft" &&
        !views.study.classList.contains("hidden") &&
        modal.classList.contains("hidden") &&
        !typing
    ) {
        $("prev-btn").click();
    }
});

/* INITIALIZE APPLICATION */

renderDashboard();
renderStudy();
renderQuizStats();
navigate("dashboard");
