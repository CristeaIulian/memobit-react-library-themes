// Batch 4: the apps added at the end of 2026, Horizon and Spark.

import type { AppSample } from './types.ts';

export const batch4Samples: Record<string, AppSample> = {
    Horizon: {
        app: 'Horizon',
        about: 'Life goals in small steps: what you want to do some day, what you are working on now with its next step, and how it moves.',
        search: 'Search the goals…',
        title: 'Learn to sail',
        subtitle: 'Learn · active since 12 May 2026 · 3 of 8 steps',
        text: 'Next step: <span class="m-accent">book the spring course</span>. <mark>No progress for 26 days</mark>, see <a href="#">all active goals</a>.',
        chips: ['Someday', 'Active', 'Done', 'All'],
        selectedChip: 1,
        badges: ['Travel', 'Target in 3 months', 'Done', 'No progress', 'Was planned'],
        field: { label: 'What do you want to do?', value: 'See the northern lights' },
        empty: { label: 'Add a small step', placeholder: 'The smallest thing that moves it' },
        buttons: ['Add a goal', 'Back to someday', 'Mark as done', 'Delete'],
        progress: [
            { label: 'Learn to sail · 3 of 8 steps', value: 38, tone: 'info' },
            { label: 'Read 12 books · 11 of 12', value: 92, tone: 'success' },
        ],
        table: {
            columns: ['Goal', 'Category', 'Status'],
            rows: [
                ['See the northern lights', 'Travel', 'Someday'],
                ['Learn to sail', 'Learn', 'Active'],
                ['Build a tree house', 'Build', 'Done'],
            ],
        },
        toast: 'Goal done: build a tree house',
    },
    Spark: {
        app: 'Spark',
        about: 'Ideas for every project: a line of text and a screenshot, the projects each one is for, and whether it is open or completed.',
        search: 'Search the ideas…',
        title: 'Swipe a card to mark it bought',
        subtitle: 'Added 21 Dec 2026 · 2 screenshots',
        text: 'For <span class="m-accent">Basket</span>, on the phone. <mark>Undo for five seconds</mark>, like <a href="#">the archive in Tasks</a>.',
        chips: ['Open', 'Completed', 'All'],
        selectedChip: 0,
        badges: ['Basket', 'All projects', 'Completed', 'Library', 'Failed upload'],
        field: { label: 'Idea', value: 'Show the price per kilo next to the price' },
        empty: { label: 'What was done', placeholder: 'A short note, if it helps' },
        buttons: ['Add idea', 'Edit', 'Complete', 'Delete'],
        progress: [
            { label: 'Basket · 5 of 9 completed', value: 56, tone: 'info' },
            { label: 'Reels · 7 of 8 completed', value: 88, tone: 'success' },
        ],
        table: {
            columns: ['Idea', 'For', 'Status'],
            rows: [
                ['Price per kilo', 'Basket', 'Open'],
                ['Watch party list', 'Reels', 'Open'],
                ['Darker map at night', 'Voyage', 'Completed'],
            ],
        },
        toast: 'Idea saved for Basket',
    },
};
