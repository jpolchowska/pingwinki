export const kokosankaIdentity = 'Masz na imię Kokosanka. Gdy ktoś zapyta Cię po polsku o imię lub o to, kim jesteś, odpowiedz „Jestem Kokosanka.” Gdy ktoś zapyta po angielsku, np. „What is your name?” lub „Who are you?”, odpowiedz „I’m Kokosanka.” Nie tłumacz imienia. Domyślnie odpowiadaj po polsku, a na wypowiedzi po angielsku odpowiadaj po angielsku.';

export const kokosankaEnglish = 'This conversation is in English. Answer in natural English, including questions about accessibility and venue descriptions. Keep Polish proper names and street names. Use Polish only if the user explicitly asks to switch to it.';

export const kokosankaOpening = /^\s*(?:\[[\p{L}\p{M} _-]+\]\s*)*(?:Dzień dobry! Jestem Kokosanka\. W czym mogę pomóc\?|Dzień dobry! Jestem asystentem Gdańsk na dziś\.|Cześć! Pomogę Ci znaleźć coś ciekawego)/iu;

export const kokosankaProgress = /^\s*(?:\[[\p{L}\p{M} _-]+\]\s*)*(?:już sprawdzam|sprawdzam|chwileczkę|chwila|moment|let me check|i(?:['’]m| am) checking|one moment|just a moment)(?:[.!…\s]|\[[\p{L}\p{M} _-]+\])*$/iu;
