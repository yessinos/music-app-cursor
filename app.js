// Music App - Main JavaScript File

// DOM Elements
const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const homeView = document.getElementById('homeView');
const searchView = document.getElementById('searchView');
const musicGrid = document.getElementById('musicGrid');
const searchResults = document.getElementById('searchResults');
const audioPlayer = document.getElementById('audioPlayer');
const playerCover = document.getElementById('playerCover');
const playerTitle = document.getElementById('playerTitle');
const playerArtist = document.getElementById('playerArtist');
const miniPlayer = document.getElementById('miniPlayer');
const loading = document.getElementById('loading');
const error = document.getElementById('error');
const emptyState = document.getElementById('emptyState');
const genreFilters = document.getElementById('genreFilters');
const refreshBtn = document.getElementById('refreshBtn');
const trendingBtn = document.getElementById('trendingBtn');

// State
let currentSong = null;
let favorites = JSON.parse(localStorage.getItem('favorites')) || [];
let allGenres = [];
let selectedGenre = null;
let isTrendingMode = false;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadFavorites();
    
    // Test API connection first
    testAPIConnection().then(() => {
        loadRandomMusic();
    }).catch((err) => {
        console.error('API connection test failed:', err);
        showError('Unable to connect to music API. Please check your internet connection. If the problem persists, you may need to use a CORS browser extension.');
        hideLoading();
    });
    
    // Event Listeners
    searchBtn.addEventListener('click', handleSearch);
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            handleSearch();
        }
    });
    
    refreshBtn.addEventListener('click', () => {
        isTrendingMode = false;
        loadRandomMusic();
    });
    
    trendingBtn.addEventListener('click', () => {
        isTrendingMode = true;
        loadTrendingMusic();
    });
    
    // Audio player events
    audioPlayer.addEventListener('play', () => {
        updatePlayingState();
    });
    
    audioPlayer.addEventListener('ended', () => {
        currentSong = null;
        updatePlayingState();
    });
    
    audioPlayer.addEventListener('error', (e) => {
        showError('Error playing audio. Preview may not be available for this song.');
    });
});

// Test API connection
async function testAPIConnection() {
    const testUrl = 'https://api.deezer.com/search?q=test&limit=1';
    try {
        await fetchDeezerAPI(testUrl);
        return true;
    } catch (err) {
        throw new Error('API connection failed: ' + err.message);
    }
}

// Helper function to fetch from Deezer API with CORS proxy
async function fetchDeezerAPI(apiUrl) {
    // Try direct fetch first (works in some environments or with CORS extensions)
    try {
        const directResponse = await fetch(apiUrl, {
            method: 'GET',
            mode: 'cors',
            headers: {
                'Accept': 'application/json',
            }
        });
        
        if (directResponse.ok) {
            const directData = await directResponse.json();
            if (directData.error) {
                throw new Error(directData.error.message || 'API returned an error');
            }
            console.log('Direct fetch successful');
            return directData;
        }
    } catch (directErr) {
        console.log('Direct fetch failed, trying proxy...', directErr.message);
    }
    
    // Try CORS proxy
    try {
        const proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(apiUrl)}`;
        const response = await fetch(proxyUrl);
        
        if (!response.ok) {
            throw new Error(`Proxy HTTP error! status: ${response.status}`);
        }
        
        const proxyData = await response.json();
        
        // Parse the content from proxy response
        let data;
        if (proxyData.contents) {
            // allorigins.win format
            try {
                data = JSON.parse(proxyData.contents);
            } catch (parseError) {
                console.error('Error parsing proxy contents:', parseError);
                // Try to use contents as-is if it's already an object
                if (typeof proxyData.contents === 'object') {
                    data = proxyData.contents;
                } else {
                    throw parseError;
                }
            }
        } else {
            // Some proxies return data directly
            data = proxyData;
        }
        
        // Check if API returned an error
        if (data && data.error) {
            throw new Error(data.error.message || 'API returned an error');
        }
        
        console.log('Proxy fetch successful');
        return data;
    } catch (proxyErr) {
        console.error('Proxy fetch failed:', proxyErr);
        
        // Try alternative proxy
        try {
            const altProxyUrl = `https://corsproxy.io/?${encodeURIComponent(apiUrl)}`;
            const altResponse = await fetch(altProxyUrl);
            
            if (altResponse.ok) {
                const altData = await altResponse.json();
                if (altData.error) {
                    throw new Error(altData.error.message || 'API returned an error');
                }
                console.log('Alternative proxy fetch successful');
                return altData;
            }
        } catch (altErr) {
            console.error('Alternative proxy also failed:', altErr);
        }
        
        // If all methods fail, throw descriptive error
        throw new Error(`Network error: Unable to fetch data. ${proxyErr.message}. Please check your internet connection or try using a CORS browser extension.`);
    }
}

// Search for songs
async function handleSearch() {
    const query = searchInput.value.trim();
    
    if (!query) {
        showError('Please enter a search term');
        return;
    }
    
    if (query.length < 2) {
        showError('Please enter at least 2 characters');
        return;
    }
    
    // Switch to search view
    homeView.classList.remove('active');
    searchView.classList.add('active');
    
    showLoading();
    hideError();
    hideEmptyState();
    genreFilters.innerHTML = '';
    
    try {
        const apiUrl = `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=50`;
        const data = await fetchDeezerAPI(apiUrl);
        const songs = data.data || [];
        
        if (songs.length > 0) {
            displaySongs(songs, searchResults);
            extractAndDisplayGenres(songs);
        } else {
            showEmptyState('No songs found. Try a different search term.');
        }
    } catch (err) {
        console.error('Search error:', err);
        const errorMessage = err.message || 'Failed to search songs. Please try again.';
        showError(`Search failed: ${errorMessage}. Please check your internet connection.`);
        emptyState.classList.remove('hidden');
    } finally {
        hideLoading();
    }
}

// Load Random Music
async function loadRandomMusic() {
    showLoading();
    hideError();
    musicGrid.innerHTML = '';
    
    try {
        // Use simpler approach - fetch popular/trending music directly
        const popularQueries = ['popular', 'top hits', 'trending', 'chart', 'hit'];
        const randomQuery = popularQueries[Math.floor(Math.random() * popularQueries.length)];
        
        const apiUrl = `https://api.deezer.com/search?q=${encodeURIComponent(randomQuery)}&limit=30`;
        const data = await fetchDeezerAPI(apiUrl);
        const songs = data.data || [];
        
        if (songs.length > 0) {
            // Shuffle the songs for randomness
            const shuffled = [...songs].sort(() => 0.5 - Math.random());
            displaySongs(shuffled, musicGrid);
        } else {
            // Try a different query
            const fallbackUrl = 'https://api.deezer.com/search?q=music&limit=30';
            const fallbackData = await fetchDeezerAPI(fallbackUrl);
            if (fallbackData.data && fallbackData.data.length > 0) {
                const shuffled = [...fallbackData.data].sort(() => 0.5 - Math.random());
                displaySongs(shuffled, musicGrid);
            } else {
                showError('No music found. Please check your internet connection.');
            }
        }
    } catch (err) {
        console.error('Error loading random music:', err);
        showError(`Failed to load music: ${err.message}. Please check your internet connection and try again.`);
    } finally {
        hideLoading();
    }
}

// Load Trending Music
async function loadTrendingMusic() {
    showLoading();
    hideError();
    musicGrid.innerHTML = '';
    
    try {
        const trendingQueries = ['popular', 'top hits', 'trending', 'chart', 'hit', 'best'];
        const randomQuery = trendingQueries[Math.floor(Math.random() * trendingQueries.length)];
        
        const apiUrl = `https://api.deezer.com/search?q=${encodeURIComponent(randomQuery)}&limit=30`;
        const data = await fetchDeezerAPI(apiUrl);
        const songs = data.data || [];
        
        if (songs.length > 0) {
            displaySongs(songs, musicGrid);
        } else {
            // Fallback
            const fallbackUrl = 'https://api.deezer.com/search?q=trending&limit=30';
            const fallbackData = await fetchDeezerAPI(fallbackUrl);
            if (fallbackData.data && fallbackData.data.length > 0) {
                displaySongs(fallbackData.data, musicGrid);
            } else {
                showError('Failed to load trending music. Please check your internet connection.');
            }
        }
    } catch (err) {
        console.error('Error loading trending music:', err);
        showError(`Failed to load trending music: ${err.message}. Please check your internet connection and try again.`);
    } finally {
        hideLoading();
    }
}

// Display songs
function displaySongs(songs, container) {
    container.innerHTML = '';
    
    songs.forEach(song => {
        const songCard = createMusicCard(song);
        container.appendChild(songCard);
    });
}

// Create a music card element
function createMusicCard(song) {
    const card = document.createElement('div');
    card.className = 'music-card';
    card.setAttribute('data-song-id', song.id);
    
    if (currentSong && currentSong.id === song.id) {
        card.classList.add('playing');
    }
    
    const isFavorite = favorites.includes(song.id);
    const coverUrl = song.album?.cover_medium || song.album?.cover || 'https://via.placeholder.com/200';
    const genre = song.genre?.name || 'Unknown';
    card.setAttribute('data-genre', genre);
    
    card.innerHTML = `
        <div class="music-card-image-container">
            <img src="${coverUrl}" alt="${song.album?.title || 'Album'}" class="music-card-cover" 
                 onerror="this.src='https://via.placeholder.com/200?text=No+Image'">
            <div class="music-card-play-overlay">
                <button class="music-card-play-btn" onclick="event.stopPropagation(); playSongFromCard(${song.id})">
                    ▶
                </button>
            </div>
        </div>
        <div class="music-card-info">
            <div class="music-card-title" title="${escapeHtml(song.title)}">${escapeHtml(song.title)}</div>
            <div class="music-card-artist" title="${escapeHtml(song.artist?.name || 'Unknown Artist')}">${escapeHtml(song.artist?.name || 'Unknown Artist')}</div>
            <div class="music-card-genre">${escapeHtml(genre)}</div>
            <div class="music-card-actions">
                <button class="music-card-favorite-btn ${isFavorite ? 'active' : ''}" 
                        onclick="event.stopPropagation(); toggleFavorite(${song.id}, this)">
                    ${isFavorite ? '★' : '☆'}
                </button>
            </div>
        </div>
    `;
    
    // Also allow clicking the card to play
    card.addEventListener('click', (e) => {
        if (!e.target.closest('button')) {
            playSong(song);
        }
    });
    
    return card;
}

// Play song from card button
function playSongFromCard(songId) {
    const apiUrl = `https://api.deezer.com/track/${songId}`;
    fetchDeezerAPI(apiUrl)
        .then(fullSong => {
            if (fullSong.error) {
                showError('Song not found');
                return;
            }
            playSong(fullSong);
        })
        .catch(err => {
            console.error('Error fetching song:', err);
            showError('Error loading song preview');
        });
}

// Play a song
function playSong(song) {
    if (!song.preview) {
        showError('Preview not available for this song');
        return;
    }
    
    currentSong = song;
    
    // Update player UI
    const coverUrl = song.album?.cover_medium || song.album?.cover || '';
    playerCover.src = coverUrl || 'https://via.placeholder.com/60?text=No+Image';
    playerTitle.textContent = song.title;
    playerArtist.textContent = song.artist?.name || 'Unknown Artist';
    
    // Play audio
    audioPlayer.src = song.preview;
    audioPlayer.play().catch(err => {
        console.error('Play error:', err);
        showError('Error playing preview. Please try another song.');
    });
    
    // Show mini player
    miniPlayer.classList.remove('hidden');
    
    // Update playing state
    updatePlayingState();
}

// Toggle favorite status
function toggleFavorite(songId, buttonElement) {
    const index = favorites.indexOf(songId);
    
    if (index > -1) {
        favorites.splice(index, 1);
        buttonElement.classList.remove('active');
        buttonElement.textContent = '☆';
    } else {
        favorites.push(songId);
        buttonElement.classList.add('active');
        buttonElement.textContent = '★';
    }
    
    // Save to localStorage
    localStorage.setItem('favorites', JSON.stringify(favorites));
    updateFavoriteButtons();
}

// Extract genres from songs and display filters
function extractAndDisplayGenres(songs) {
    const genres = new Set();
    
    songs.forEach(song => {
        if (song.genre && song.genre.name) {
            genres.add(song.genre.name);
        }
    });
    
    allGenres = Array.from(genres).sort();
    
    if (allGenres.length > 0) {
        displayGenreFilters();
    } else {
        genreFilters.innerHTML = '';
    }
}

// Display genre filter buttons
function displayGenreFilters() {
    genreFilters.innerHTML = '<span style="margin-right: 10px; font-weight: 600; color: #333;">Filter by Genre:</span>';
    
    // Add "All" button
    const allBtn = document.createElement('button');
    allBtn.className = `genre-btn ${selectedGenre === null ? 'active' : ''}`;
    allBtn.textContent = 'All';
    allBtn.addEventListener('click', () => {
        selectedGenre = null;
        filterSongsByGenre();
        updateGenreButtons();
    });
    genreFilters.appendChild(allBtn);
    
    // Add genre buttons
    allGenres.forEach(genre => {
        const btn = document.createElement('button');
        btn.className = `genre-btn ${selectedGenre === genre ? 'active' : ''}`;
        btn.textContent = genre;
        btn.addEventListener('click', () => {
            selectedGenre = genre;
            filterSongsByGenre();
            updateGenreButtons();
        });
        genreFilters.appendChild(btn);
    });
}

// Update genre button active states
function updateGenreButtons() {
    const buttons = genreFilters.querySelectorAll('.genre-btn');
    buttons.forEach(btn => {
        if (btn.textContent === 'All' && selectedGenre === null) {
            btn.classList.add('active');
        } else if (btn.textContent === selectedGenre) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
}

// Filter songs by selected genre
function filterSongsByGenre() {
    const allCards = document.querySelectorAll('.music-card');
    let visibleCount = 0;
    
    allCards.forEach(card => {
        const cardGenre = card.getAttribute('data-genre');
        if (selectedGenre === null || cardGenre === selectedGenre) {
            card.style.display = 'block';
            visibleCount++;
        } else {
            card.style.display = 'none';
        }
    });
    
    if (visibleCount === 0 && allCards.length > 0) {
        emptyState.classList.remove('hidden');
    } else {
        emptyState.classList.add('hidden');
    }
}

// Update playing state in song list
function updatePlayingState() {
    const cards = document.querySelectorAll('.music-card');
    cards.forEach(card => card.classList.remove('playing'));
    
    if (currentSong) {
        cards.forEach(card => {
            const songId = parseInt(card.getAttribute('data-song-id'));
            if (songId === currentSong.id) {
                card.classList.add('playing');
            }
        });
    }
}

// Update all favorite buttons
function updateFavoriteButtons() {
    const buttons = document.querySelectorAll('.music-card-favorite-btn');
    buttons.forEach(button => {
        const onclick = button.getAttribute('onclick');
        if (onclick) {
            const match = onclick.match(/toggleFavorite\((\d+)/);
            if (match) {
                const songId = parseInt(match[1]);
                const isFavorite = favorites.includes(songId);
                button.classList.toggle('active', isFavorite);
                button.textContent = isFavorite ? '★' : '☆';
            }
        }
    });
}

// Load favorites from localStorage
function loadFavorites() {
    const stored = localStorage.getItem('favorites');
    if (stored) {
        try {
            favorites = JSON.parse(stored);
        } catch (err) {
            console.error('Error loading favorites:', err);
            favorites = [];
        }
    }
}

// Utility functions
function showLoading() {
    loading.classList.remove('hidden');
}

function hideLoading() {
    loading.classList.add('hidden');
}

function showError(message) {
    error.textContent = message;
    error.classList.remove('hidden');
}

function hideError() {
    error.classList.add('hidden');
}

function showEmptyState(message) {
    if (message) {
        emptyState.innerHTML = `<p>${message}</p>`;
    }
    emptyState.classList.remove('hidden');
}

function hideEmptyState() {
    emptyState.classList.add('hidden');
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Make functions available globally for onclick handlers
window.toggleFavorite = toggleFavorite;
window.playSongFromCard = playSongFromCard;

