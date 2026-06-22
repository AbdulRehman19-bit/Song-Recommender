// ============================================
// Music Player Application
// ============================================

class MusicPlayer {
    constructor() {
        this.audio = document.getElementById('audio-player');
        this.songs = [];
        this.currentSongIndex = -1;
        this.isPlaying = false;

        this.initElements();
        this.initEventListeners();
        this.loadSongs();
    }

    initElements() {
        // Player controls
        this.playBtn = document.getElementById('play-btn');
        this.playIcon = document.getElementById('play-icon');
        this.prevBtn = document.getElementById('prev-btn');
        this.nextBtn = document.getElementById('next-btn');

        // Progress
        this.progressBar = document.getElementById('progress-bar');
        this.progressFill = document.getElementById('progress-fill');
        this.currentTimeEl = document.getElementById('current-time');
        this.durationEl = document.getElementById('duration');

        // Volume
        this.volumeSlider = document.getElementById('volume-slider');
        this.volumeBtn = document.getElementById('volume-btn');
        this.volumeIcon = document.getElementById('volume-icon');

        // Display
        this.songGrid = document.getElementById('song-grid');
        this.loadingEl = document.getElementById('loading');
        this.currentSongTitle = document.getElementById('current-song-title');
        this.currentSongArtist = document.getElementById('current-song-artist');
        this.recommendationsEl = document.getElementById('recommendations');
    }

    initEventListeners() {
        // Player controls
        this.playBtn.addEventListener('click', () => this.togglePlay());
        this.prevBtn.addEventListener('click', () => this.prevSong());
        this.nextBtn.addEventListener('click', () => this.nextSong());

        // Audio events
        this.audio.addEventListener('timeupdate', () => this.updateProgress());
        this.audio.addEventListener('loadedmetadata', () => this.updateDuration());
        this.audio.addEventListener('ended', () => this.nextSong());
        this.audio.addEventListener('error', (e) => this.handleError(e));

        // Progress bar click
        this.progressBar.addEventListener('click', (e) => this.seek(e));

        // Volume
        this.volumeSlider.addEventListener('input', () => this.setVolume());
        this.volumeBtn.addEventListener('click', () => this.toggleMute());

        // Set initial volume
        this.audio.volume = this.volumeSlider.value / 100;

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => this.handleKeyboard(e));
    }

    async loadSongs() {
        try {
            const response = await fetch('/api/songs');

            if (!response.ok) {
                throw new Error(`Server returned ${response.status}`);
            }

            const data = await response.json();

            if (data.error) {
                throw new Error(data.error);
            }

            this.songs = data.songs || [];
            this.renderSongs();
        } catch (error) {
            console.error('Error loading songs:', error);
            this.songGrid.innerHTML = `
                <div class="empty-state" style="grid-column: 1/-1;">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                        <circle cx="12" cy="12" r="10"></circle>
                        <line x1="15" y1="9" x2="9" y2="15"></line>
                        <line x1="9" y1="9" x2="15" y2="15"></line>
                    </svg>
                    <p>Error loading songs: ${error.message}<br>Check browser console for details.</p>
                </div>
            `;
        }
    }

    renderSongs() {
        if (this.songs.length === 0) {
            this.songGrid.innerHTML = `
                <div class="empty-state" style="grid-column: 1/-1;">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                        <path d="M9 18V5l12-2v13M6 21a3 3 0 100-6 3 3 0 000 6zM18 19a3 3 0 100-6 3 3 0 000 6z"></path>
                    </svg>
                    <p>No songs found in database.<br>Run the feature extraction first.</p>
                </div>
            `;
            return;
        }

        this.songGrid.innerHTML = this.songs.map((song, index) => `
            <div class="song-card" data-index="${index}" data-id="${song.id}">
                <div class="song-artwork">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="10"></circle>
                        <circle cx="12" cy="12" r="3"></circle>
                    </svg>
                    <div class="play-overlay">
                        <svg viewBox="0 0 24 24" fill="currentColor">
                            <path d="M8 5v14l11-7z"></path>
                        </svg>
                    </div>
                </div>
                <div class="song-info">
                    <h3>${this.formatSongName(song.name)}</h3>
                    <p>Folder ${song.folder}</p>
                </div>
            </div>
        `).join('');

        // Add click listeners to song cards
        document.querySelectorAll('.song-card').forEach(card => {
            card.addEventListener('click', () => {
                const index = parseInt(card.dataset.index);
                this.playSong(index);
            });
        });
    }

    formatSongName(name) {
        // Format track ID to be more readable
        const trackId = parseInt(name);
        if (!isNaN(trackId)) {
            return `Track ${trackId}`;
        }
        return name;
    }

    playSong(index) {
        if (index < 0 || index >= this.songs.length) return;

        const song = this.songs[index];
        this.currentSongIndex = index;

        // Handle both external URLs and local file paths
        let audioUrl;
        if (song.file_path.startsWith('http://') || song.file_path.startsWith('https://')) {
            audioUrl = song.file_path;  // Use external URL directly
        } else {
            audioUrl = `/audio/${encodeURIComponent(song.file_path)}`;
        }

        this.audio.src = audioUrl;
        this.audio.load();
        this.audio.play()
            .then(() => {
                this.isPlaying = true;
                this.updatePlayButton();
            })
            .catch(err => {
                console.error('Playback error:', err);
            });

        // Update UI
        this.currentSongTitle.textContent = song.name;
        this.currentSongArtist.textContent = song.folder;

        // Update active card
        document.querySelectorAll('.song-card').forEach(card => {
            card.classList.remove('active');
        });
        document.querySelector(`.song-card[data-index="${index}"]`)?.classList.add('active');

        // Load recommendations
        this.loadRecommendations(song.id);
    }


    async loadRecommendations(songId) {
        this.recommendationsEl.innerHTML = `
            <div class="loading">
                <div class="spinner"></div>
                <p>Finding similar songs...</p>
            </div>
        `;

        try {
            const response = await fetch(`/api/recommend/${songId}`);
            const data = await response.json();

            if (data.error) {
                throw new Error(data.error);
            }

            this.renderRecommendations(data.recommendations);
        } catch (error) {
            console.error('Error loading recommendations:', error);
            this.recommendationsEl.innerHTML = `
                <div class="empty-state">
                    <p>Could not load recommendations</p>
                </div>
            `;
        }
    }

    renderRecommendations(recommendations) {
        if (recommendations.length === 0) {
            this.recommendationsEl.innerHTML = `
                <div class="empty-state">
                    <p>No recommendations found</p>
                </div>
            `;
            return;
        }

        this.recommendationsEl.innerHTML = recommendations.map(rec => `
            <div class="recommendation-item" data-filepath="${rec.file_path}" data-id="${rec.id}">
                <div class="recommendation-artwork">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="10"></circle>
                        <circle cx="12" cy="12" r="3"></circle>
                    </svg>
                </div>
                <div class="recommendation-info">
                    <h4>${this.formatSongName(rec.name)}</h4>
                    <p>Folder ${rec.folder}</p>
                </div>
                <span class="similarity-badge">${Math.round(rec.similarity * 100)}%</span>
            </div>
        `).join('');

        // Add click listeners
        document.querySelectorAll('.recommendation-item').forEach(item => {
            item.addEventListener('click', () => {
                const songId = item.dataset.id;
                const songIndex = this.songs.findIndex(s => s.id === songId);
                if (songIndex !== -1) {
                    this.playSong(songIndex);
                }
            });
        });
    }

    togglePlay() {
        if (this.currentSongIndex === -1 && this.songs.length > 0) {
            this.playSong(0);
            return;
        }

        if (this.isPlaying) {
            this.audio.pause();
            this.isPlaying = false;
        } else {
            this.audio.play();
            this.isPlaying = true;
        }
        this.updatePlayButton();
    }

    updatePlayButton() {
        if (this.isPlaying) {
            this.playIcon.innerHTML = '<path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z"></path>';
        } else {
            this.playIcon.innerHTML = '<path d="M8 5v14l11-7z"></path>';
        }
    }

    prevSong() {
        if (this.currentSongIndex > 0) {
            this.playSong(this.currentSongIndex - 1);
        } else if (this.songs.length > 0) {
            this.playSong(this.songs.length - 1);
        }
    }

    nextSong() {
        if (this.currentSongIndex < this.songs.length - 1) {
            this.playSong(this.currentSongIndex + 1);
        } else if (this.songs.length > 0) {
            this.playSong(0);
        }
    }

    updateProgress() {
        const currentTime = this.audio.currentTime;
        const duration = this.audio.duration || 0;
        const percent = duration ? (currentTime / duration) * 100 : 0;

        this.progressFill.style.width = `${percent}%`;
        this.currentTimeEl.textContent = this.formatTime(currentTime);
    }

    updateDuration() {
        this.durationEl.textContent = this.formatTime(this.audio.duration);
    }

    formatTime(seconds) {
        if (isNaN(seconds)) return '0:00';
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }

    seek(e) {
        const rect = this.progressBar.getBoundingClientRect();
        const percent = (e.clientX - rect.left) / rect.width;
        this.audio.currentTime = percent * this.audio.duration;
    }

    setVolume() {
        const volume = this.volumeSlider.value / 100;
        this.audio.volume = volume;
        this.updateVolumeIcon();
    }

    toggleMute() {
        this.audio.muted = !this.audio.muted;
        this.updateVolumeIcon();
    }

    updateVolumeIcon() {
        const volume = this.audio.muted ? 0 : this.audio.volume;
        if (volume === 0) {
            this.volumeIcon.innerHTML = '<path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"></path>';
        } else if (volume < 0.5) {
            this.volumeIcon.innerHTML = '<path d="M18.5 12c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM5 9v6h4l5 5V4L9 9H5z"></path>';
        } else {
            this.volumeIcon.innerHTML = '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"></path>';
        }
    }

    handleKeyboard(e) {
        switch (e.code) {
            case 'Space':
                e.preventDefault();
                this.togglePlay();
                break;
            case 'ArrowLeft':
                this.audio.currentTime -= 5;
                break;
            case 'ArrowRight':
                this.audio.currentTime += 5;
                break;
            case 'ArrowUp':
                this.volumeSlider.value = Math.min(100, parseInt(this.volumeSlider.value) + 10);
                this.setVolume();
                break;
            case 'ArrowDown':
                this.volumeSlider.value = Math.max(0, parseInt(this.volumeSlider.value) - 10);
                this.setVolume();
                break;
        }
    }

    handleError(e) {
        console.error('Audio error:', e);
        this.currentSongTitle.textContent = 'Error loading song';
        this.isPlaying = false;
        this.updatePlayButton();
    }
}

// Initialize player when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.musicPlayer = new MusicPlayer();
});
