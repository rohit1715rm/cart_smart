let searchTerm = '';
let cart = [];
let view = 'search';
let subscription = '';
let aiSuggestion = {};
let isLoadingSuggestion = false;
let recipeOutput = null;
let isLoadingRecipe = false;
let isLoadingTTS = false;
let audioPlayer = null;
const MOCK_PRODUCTS = [
    { id: '1', name: 'Organic Bananas', platform: 'Blinkit', price: 50, category: 'produce' },
    { id: '2', name: 'Organic Bananas', platform: 'Zepto', price: 55, category: 'produce' },
    { id: '3', name: 'Organic Bananas', platform: 'Swiggy Instamart', price: 52, category: 'produce' },
    { id: '4', name: 'Milk (1L)', platform: 'Blinkit', price: 60, category: 'dairy' },
    { id: '5', name: 'Milk (1L)', platform: 'Zepto', price: 62, category: 'dairy' },
    { id: '6', name: 'Milk (1L)', platform: 'Swiggy Instamart', price: 61, category: 'dairy' },
    { id: '7', name: 'Potato Chips', platform: 'Blinkit', price: 40, category: 'snacks' },
    { id: '8', name: 'Potato Chips', platform: 'Zepto', price: 40, category: 'snacks' },
    { id: '9', name: 'Potato Chips', platform: 'Swiggy Instamart', price: 40, category: 'snacks' },
    { id: '10', name: 'Artisan Sourdough', platform: 'Blinkit', price: 120, category: 'bakery' },
    { id: '11', name: 'Artisan Sourdough', platform: 'Zepto', price: 125, category: 'bakery' },
    { id: '12', name: 'Artisan Sourdough', platform: 'Swiggy Instamart', price: 120, category: 'bakery' },
    { id: '13', name: 'Specialty Coffee Beans', platform: 'Blinkit', price: 350, category: 'beverages' },
    { id: '14', name: 'Specialty Coffee Beans', platform: 'Zepto', price: 360, category: 'beverages' },
    { id: '15', name: 'Specialty Coffee Beans', platform: 'Swiggy Instamart', price: 355, category: 'beverages' },
    { id: '16', name: 'Avocado', platform: 'Blinkit', price: 65, category: 'produce' },
    { id: '17', name: 'Avocado', platform: 'Zepto', price: 68, category: 'produce' },
    { id: '18', name: 'Avocado', platform: 'Swiggy Instamart', price: 64, category: 'produce' },
    { id: '19', name: 'Oat Milk', platform: 'Blinkit', price: 100, category: 'dairy', isNotAvailableOn: ['Zepto'] },
    { id: '20', name: 'Oat Milk', platform: 'Zepto', price: 105, category: 'dairy' },
    { id: '21', name: 'Oat Milk', platform: 'Swiggy Instamart', price: 102, category: 'dairy' },
    { id: '22', name: 'Gourmet Cheese', platform: 'Blinkit', price: 250, category: 'dairy', isUnique: true },
    { id: '23', name: 'Gourmet Cheese', platform: 'Zepto', price: 260, category: 'dairy' },
    { id: '24', name: 'Gourmet Cheese', platform: 'Swiggy Instamart', price: 255, category: 'dairy' },
];

// --- API Functions ---
/**
 * @param {string} productName The name of the product to get a suggestion for.
 * @returns {Promise<string>} The suggested product name.
 */
async function getAISuggestion(productName) {
    const prompt = `Suggest a similar product for "${productName}" that is a substitute. Provide only the name of the similar product, nothing else.`;
    const chatHistory = [{ role: "user", parts: [{ text: prompt }] }];
    const payload = { contents: chatHistory };
    const apiKey = "" 
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;

    const maxRetries = 3;
    let retries = 0;
    let delay = 1000;

    while (retries < maxRetries) {
        try {
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                if (response.status === 429) {
                    console.warn(`API rate limit exceeded. Retrying in ${delay / 1000}s...`);
                    await new Promise(res => setTimeout(res, delay));
                    delay *= 2;
                    retries++;
                    continue;
                }
                throw new Error(`API call failed with status: ${response.status}`);
            }

            const result = await response.json();
            const text = result?.candidates?.[0]?.content?.parts?.[0]?.text;
            return text ? text.trim() : 'No suggestion found.';
        } catch (error) {
            console.error('Error fetching AI suggestion:', error);
            retries++;
            if (retries === maxRetries) {
                return 'Failed to get a suggestion.';
            }
            await new Promise(res => setTimeout(res, delay));
            delay *= 2;
        }
    }
    return 'Failed to get a suggestion.';
}

/**
 * Generates a recipe from the items in the cart using the Gemini API.
 * @returns {Promise<object>} A JSON object containing the recipe.
 */
async function generateRecipe() {
    const ingredientList = cart.map(item => item.name).join(', ');
    const prompt = `Based on these ingredients: ${ingredientList}. Generate a simple recipe.`;

    const payload = {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
            responseMimeType: "application/json",
            responseSchema: {
                type: "OBJECT",
                properties: {
                    "recipeName": { "type": "STRING" },
                    "ingredients": { "type": "ARRAY", "items": { "type": "STRING" } },
                    "instructions": { "type": "STRING" }
                },
                "propertyOrdering": ["recipeName", "ingredients", "instructions"]
            }
        }
    };
    const apiKey = ""
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;

    isLoadingRecipe = true;
    renderApp();

    try {
        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            throw new Error(`API call failed with status: ${response.status}`);
        }

        const result = await response.json();
        const jsonText = result?.candidates?.[0]?.content?.parts?.[0]?.text;
        recipeOutput = JSON.parse(jsonText);
    } catch (error) {
        console.error('Error generating recipe:', error);
        recipeOutput = { error: "Failed to generate recipe." };
    } finally {
        isLoadingRecipe = false;
        renderApp();
    }
}


async function readCartOutLoud() {
    if (isLoadingTTS) return;
    isLoadingTTS = true;
    renderApp();

    const textToSpeak = `Your cart contains: ${cart.map(item => item.name).join(', ')}.`;
    const payload = {
        contents: [{
            parts: [{ text: textToSpeak }]
        }],
        generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
                voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: "Zephyr" }
                }
            }
        },
        model: "gemini-2.5-flash-preview-tts"
    };

    const apiKey = "";
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`;

    const base64ToArrayBuffer = (base64) => {
        const binaryString = atob(base64);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }
        return bytes.buffer;
    };

    const pcmToWav = (pcm16, sampleRate) => {
        const dataLength = pcm16.length * 2;
        const buffer = new ArrayBuffer(44 + dataLength);
        const view = new DataView(buffer);
        let offset = 0;
        
        const writeString = (str) => {
            for (let i = 0; i < str.length; i++) {
                view.setUint8(offset + i, str.charCodeAt(i));
            }
            offset += str.length;
        };

        writeString('RIFF');
        view.setUint32(offset, 36 + dataLength, true); offset += 4;
        writeString('WAVE');
        writeString('fmt ');
        view.setUint32(offset, 16, true); offset += 4;
        view.setUint16(offset, 1, true); offset += 2;
        view.setUint16(offset, 1, true); offset += 2;
        view.setUint32(offset, sampleRate, true); offset += 4;
        view.setUint32(offset, sampleRate * 2, true); offset += 4;
        view.setUint16(offset, 2, true); offset += 2;
        view.setUint16(offset, 16, true); offset += 2;
        writeString('data');
        view.setUint32(offset, dataLength, true); offset += 4;

        for (let i = 0; i < pcm16.length; i++) {
            view.setInt16(offset, pcm16[i], true);
            offset += 2;
        }

        return new Blob([view], { type: 'audio/wav' });
    };

    try {
        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            throw new Error(`TTS API call failed with status: ${response.status}`);
        }

        const result = await response.json();
        const part = result?.candidates?.[0]?.content?.parts?.[0];
        const audioData = part?.inlineData?.data;
        const mimeType = part?.inlineData?.mimeType;

        if (audioData && mimeType && mimeType.startsWith("audio/L16")) {
            const sampleRateMatch = mimeType.match(/rate=(\d+)/);
            const sampleRate = sampleRateMatch ? parseInt(sampleRateMatch[1], 10) : 16000;
            const pcmData = base64ToArrayBuffer(audioData);
            const pcm16 = new Int16Array(pcmData);
            const wavBlob = pcmToWav(pcm16, sampleRate);
            const audioUrl = URL.createObjectURL(wavBlob);
            
            if (audioPlayer) {
                audioPlayer.pause();
                URL.revokeObjectURL(audioPlayer.src);
            }
            audioPlayer = new Audio(audioUrl);
            audioPlayer.play();
        } else {
            console.error('Invalid audio data received from API');
        }
    } catch (error) {
        console.error('Error with TTS:', error);
    } finally {
        isLoadingTTS = false;
        renderApp();
    }
}

function setView(newView) {
    view = newView;
    if (newView === 'cart') {
        recipeOutput = null;
    }
    renderApp();
}

function addToCart(product) {
    cart.push(product);
    updateCartCount();
    renderView();
}

function removeFromCart(productId) {
    const index = cart.findIndex(item => item.id === productId);
    if (index > -1) {
        cart.splice(index, 1);
    }
    updateCartCount();
    renderView();
}

function updateCartCount() {
    const cartCountEl = document.getElementById('cart-count');
    if (cart.length > 0) {
        cartCountEl.textContent = cart.length;
        cartCountEl.classList.remove('hidden');
        document.getElementById('checkout-button').classList.remove('hidden');
    } else {
        cartCountEl.classList.add('hidden');
        document.getElementById('checkout-button').classList.add('hidden');
    }
}

async function handleAISuggestion(product, buttonEl, suggestionEl) {
    if (aiSuggestion[product.id]) return;
    
    buttonEl.innerHTML = `<div class="loading-spinner"></div>`;
    buttonEl.disabled = true;
    
    const suggestion = await getAISuggestion(product.name);
    aiSuggestion[product.id] = suggestion;

    buttonEl.innerHTML = 'Suggest similar';
    buttonEl.disabled = false;
    
    if (suggestionEl) {
        suggestionEl.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-heart-pulse inline mr-1"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.65 0-3.37 1-4.97 2.73C10.85 4.73 9.13 3 7.5 3A5.5 5.5 0 0 0 2 8.5c0 2.3 1.51 4.04 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.36-1.52a.85.85 0 0 1 .79-.66h.79a.85.85 0 0 1 .79.66L14.5 12h5.78"/></svg>
            ${product.isUnique ? 'Unique to this platform' : (aiSuggestion[product.id] || '')}
        `;
        suggestionEl.classList.remove('hidden');
    }
}

function calculateTotalPrice(platform, isSubscription) {
    let total = 0;
    let notAvailable = 0;
    const items = {};

    cart.forEach(item => {
        const isNotAvailable = item.isNotAvailableOn?.includes(platform) || (platform !== 'multi' && !MOCK_PRODUCTS.find(p => p.name === item.name && p.platform === platform));
        
        if (isNotAvailable) {
            notAvailable++;
            items[item.id] = { ...item, isAvailable: false };
        } else {
            const itemOnPlatform = MOCK_PRODUCTS.find(p => p.name === item.name && p.platform === platform);
            if (itemOnPlatform) {
                total += itemOnPlatform.price;
                items[item.id] = { ...itemOnPlatform, isAvailable: true };
            } else {
                total += item.price;
                items[item.id] = { ...item, isAvailable: true };
            }
        }
    });

    if (isSubscription && subscription === platform) {
        total = total * 0.9;
    }

    return { total, notAvailable, items };
}

function renderSearch() {
    const mainContent = document.getElementById('main-content');
    let filteredProducts = MOCK_PRODUCTS;
    if (searchTerm) {
        const lowerSearchTerm = searchTerm.toLowerCase();
        filteredProducts = MOCK_PRODUCTS.filter(product =>
            product.name.toLowerCase().includes(lowerSearchTerm)
        );
    }

    mainContent.innerHTML = `
        <div class="flex flex-col space-y-4">
            <h2 class="text-2xl font-bold">Search for Products</h2>
            <div class="relative">
                <input
                    id="search-input"
                    type="text"
                    placeholder="Search for products..."
                    value="${searchTerm}"
                    class="w-full pl-10 pr-4 py-2 border rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" id="products-list">
                ${filteredProducts.map(product => `
                    <div class="p-4 bg-white rounded-xl shadow-md flex justify-between items-center">
                        <div>
                            <h3 class="font-semibold">${product.name}</h3>
                            <p class="text-sm text-gray-500">${product.platform}</p>
                            <p class="text-lg font-bold">₹${product.price}</p>
                        </div>
                        <button
                            onclick="addToCart({ id: '${product.id}', name: '${product.name}', platform: '${product.platform}', price: ${product.price}, isNotAvailableOn: [${(product.isNotAvailableOn || []).map(p => `'${p}'`).join(',')}], isUnique: ${product.isUnique || false} })"
                            class="p-2 bg-blue-500 text-white rounded-full hover:bg-blue-600 transition-colors"
                            aria-label="Add to cart"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-shopping-cart"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>
                        </button>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
    document.getElementById('search-input').addEventListener('input', (e) => {
        searchTerm = e.target.value;
        renderSearch();
    });
}

function renderCart() {
    const mainContent = document.getElementById('main-content');
    const recipeHtml = recipeOutput ? `
        <div class="p-6 bg-white rounded-xl shadow-md space-y-4">
            <h3 class="text-xl font-bold text-gray-800">${recipeOutput.recipeName || 'Recipe'}</h3>
            <div>
                <h4 class="font-semibold">Ingredients:</h4>
                <ul class="list-disc list-inside space-y-1">
                    ${recipeOutput.ingredients ? recipeOutput.ingredients.map(ing => `<li>${ing}</li>`).join('') : ''}
                </ul>
            </div>
            <div>
                <h4 class="font-semibold">Instructions:</h4>
                <p class="text-gray-700">${recipeOutput.instructions || 'No instructions provided.'}</p>
            </div>
        </div>
    ` : '';
    
    if (cart.length === 0) {
        mainContent.innerHTML = `
            <div class="flex flex-col space-y-4">
                <h2 class="text-2xl font-bold">Your Cart</h2>
                <p class="text-center text-gray-500">Your cart is empty.</p>
                ${recipeHtml}
            </div>
        `;
    } else {
        mainContent.innerHTML = `
            <div class="flex flex-col space-y-4">
                <h2 class="text-2xl font-bold">Your Cart</h2>
                <div class="space-y-4">
                    ${cart.map(item => `
                        <div class="p-4 bg-white rounded-xl shadow-md flex justify-between items-center">
                            <div>
                                <h3 class="font-semibold">${item.name}</h3>
                                <p class="text-sm text-gray-500">From: ${item.platform}</p>
                                <p class="text-lg font-bold">₹${item.price}</p>
                            </div>
                            <button
                                onclick="removeFromCart('${item.id}')"
                                class="p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
                                aria-label="Remove from cart"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                            </button>
                        </div>
                    `).join('')}
                </div>
                
                <div class="flex flex-col md:flex-row space-y-4 md:space-y-0 md:space-x-4">
                    <button
                        onclick="generateRecipe()"
                        class="w-full px-4 py-3 bg-indigo-500 text-white rounded-xl font-medium flex items-center justify-center space-x-2 hover:bg-indigo-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        ${isLoadingRecipe ? 'disabled' : ''}
                    >
                        ${isLoadingRecipe ? `<div class="loading-spinner"></div>` : `<span>Generate Recipe ✨</span>`}
                    </button>
                    <button
                        onclick="readCartOutLoud()"
                        class="w-full px-4 py-3 bg-purple-500 text-white rounded-xl font-medium flex items-center justify-center space-x-2 hover:bg-purple-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        ${isLoadingTTS ? 'disabled' : ''}
                    >
                        ${isLoadingTTS ? `<div class="loading-spinner"></div>` : `<span>Read Cart 🗣️</span>`}
                    </button>
                </div>
                
                ${recipeHtml}
            </div>
        `;
    }
}

function renderCheckout() {
    const mainContent = document.getElementById('main-content');
    const blinkitResult = calculateTotalPrice('Blinkit', true);
    const zeptoResult = calculateTotalPrice('Zepto', true);
    const swiggyResult = calculateTotalPrice('Swiggy Instamart', true);
    const selectedResult = calculateTotalPrice('multi', false);

    const platforms = ['Blinkit', 'Zepto', 'Swiggy Instamart'];
    const results = {
        Blinkit: blinkitResult,
        Zepto: zeptoResult,
        'Swiggy Instamart': swiggyResult,
        'As Selected': selectedResult
    };

    const sortedPlatforms = Object.keys(results).sort((a, b) => {
        const totalA = results[a].total;
        const totalB = results[b].total;
        if (totalA === totalB) {
            return results[a].notAvailable - results[b].notAvailable;
        }
        return totalA - totalB;
    });
    
    mainContent.innerHTML = `
        <div class="flex flex-col space-y-4">
            <h2 class="text-2xl font-bold mb-4">Checkout & Price Comparison</h2>
            
            <div class="p-4 bg-white rounded-xl shadow-md">
                <h3 class="font-semibold text-lg mb-2">My Subscriptions</h3>
                <div class="flex flex-wrap gap-2">
                    <button
                        onclick="setSubscription('')"
                        class="px-4 py-2 rounded-full font-medium transition-colors ${subscription === '' ? 'bg-blue-500 text-white' : 'bg-gray-200 text-gray-800'}"
                    >
                        None
                    </button>
                    ${platforms.map(p => `
                        <button
                            onclick="setSubscription('${p}')"
                            class="px-4 py-2 rounded-full font-medium transition-colors ${subscription === p ? 'bg-blue-500 text-white' : 'bg-gray-200 text-gray-800'}"
                        >
                            ${p}
                        </button>
                    `).join('')}
                </div>
            </div>

            <div class="space-y-4">
                ${sortedPlatforms.map((platform) => `
                    <div class="p-6 rounded-xl shadow-lg border-2 ${platform === sortedPlatforms[0] ? 'border-green-500 bg-green-50' : 'border-gray-200 bg-white'}">
                        <h3 class="text-xl font-bold flex items-center mb-2">
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-package mr-2"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z"/><path d="m12 22v-8.72"/><path d="M12 22h-4"/><path d="M12 22h4"/><path d="M21 12V8"/><path d="M7.5 19.73 4.27 21"/><path d="m16.5 19.73 3.23 1.27"/><path d="M12 12h9"/></svg>
                            Order from ${platform}
                        </h3>
                        <div class="flex items-center space-x-2 text-3xl font-bold text-gray-800 mb-4">
                            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-dollar-sign"><line x1="12" x2="12" y1="2" y2="22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
                            <span>₹${results[platform].total.toFixed(2)}</span>
                            ${subscription === platform ? `
                                <span class="text-base text-green-600 font-semibold">(10% Sub. Discount)</span>
                            ` : ''}
                        </div>
                        
                        <div class="space-y-2">
                            ${cart.map((item) => {
                                const itemDetails = results[platform].items[item.id];
                                return `
                                    <div class="flex items-center space-x-2">
                                        ${itemDetails.isAvailable ? `
                                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-check text-green-500"><path d="M20 6 9 17l-5-5"/></svg>
                                        ` : `
                                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x text-red-500"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                                        `}
                                        <span class="flex-1 text-gray-700">${item.name}</span>
                                        ${itemDetails.isAvailable ? `
                                            <span class="text-gray-800 font-semibold">₹${itemDetails.price}</span>
                                        ` : `
                                            <div class="flex items-center space-x-2">
                                                <span class="text-red-500 italic">Not available</span>
                                                <button
                                                    id="ai-suggestion-btn-${item.id}-${platform}"
                                                    onclick="handleAISuggestion({ id: '${item.id}', name: '${item.name}', platform: '${item.platform}', price: ${item.price}, isUnique: ${item.isUnique || false} }, this, document.getElementById('ai-suggestion-text-${item.id}-${platform}'))"
                                                    class="flex items-center text-blue-500 hover:text-blue-700 text-sm"
                                                    ${isLoadingSuggestion ? 'disabled' : ''}
                                                >
                                                    ${aiSuggestion[item.id] ? 'Suggested' : 'Suggest similar'}
                                                </button>
                                                <div id="ai-suggestion-text-${item.id}-${platform}" class="text-blue-600 text-sm font-semibold ${aiSuggestion[item.id] ? '' : 'hidden'}">
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-heart-pulse inline mr-1"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.65 0-3.37 1-4.97 2.73C10.85 4.73 9.13 3 7.5 3A5.5 5.5 0 0 0 2 8.5c0 2.3 1.51 4.04 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.36-1.52a.85.85 0 0 1 .79-.66h.79a.85.85 0 0 1 .79.66L14.5 12h5.78"/></svg>
                                                    ${item.isUnique ? 'Unique to this platform' : (aiSuggestion[item.id] || '')}
                                                </div>
                                            </div>
                                        `}
                                    </div>
                                `;
                            }).join('')}
                        </div>

                        ${results[platform].notAvailable > 0 ? `
                            <p class="text-sm mt-4 text-red-500">
                                ${results[platform].notAvailable} product(s) not available on this platform.
                            </p>
                        ` : ''}
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function renderApp() {
    const backButton = document.getElementById('back-button');
    const checkoutButton = document.getElementById('checkout-button');

    if (view !== 'search') {
        backButton.classList.remove('hidden');
    } else {
        backButton.classList.add('hidden');
    }

    if (cart.length > 0 && view !== 'checkout') {
        checkoutButton.classList.remove('hidden');
    } else {
        checkoutButton.classList.add('hidden');
    }
    switch (view) {
        case 'search':
            renderSearch();
            break;
        case 'cart':
            renderCart();
            break;
        case 'checkout':
            renderCheckout();
            break;
        default:
            renderSearch();
    }
}


window.addToCart = addToCart;
window.removeFromCart = removeFromCart;
window.setSubscription = (platform) => {
    subscription = platform;
    renderApp();
};
window.handleAISuggestion = handleAISuggestion;
window.generateRecipe = generateRecipe;
window.readCartOutLoud = readCartOutLoud;
window.setView = setView;

document.addEventListener('DOMContentLoaded', () => {
    renderApp();
    document.getElementById('cart-button').addEventListener('click', () => setView('cart'));
    document.getElementById('checkout-button').addEventListener('click', () => setView('checkout'));
    document.getElementById('back-button').addEventListener('click', () => setView('search'));
});