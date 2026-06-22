// Netlify Function: /api/songs
// Returns list of songs from MongoDB or sample data fallback

const SAMPLE_SONGS = [
    {
        id: '1',
        name: 'Acoustic Breeze',
        folder: 'Samples',
        file_path: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
        features: Array.from({ length: 100 }, () => Math.random())
    },
    {
        id: '2',
        name: 'Summer Walk',
        folder: 'Samples',
        file_path: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
        features: Array.from({ length: 100 }, () => Math.random())
    },
    {
        id: '3',
        name: 'Creative Minds',
        folder: 'Samples',
        file_path: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
        features: Array.from({ length: 100 }, () => Math.random())
    },
    {
        id: '4',
        name: 'Hey',
        folder: 'Samples',
        file_path: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3',
        features: Array.from({ length: 100 }, () => Math.random())
    },
    {
        id: '5',
        name: 'Ukulele',
        folder: 'Samples',
        file_path: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3',
        features: Array.from({ length: 100 }, () => Math.random())
    },
    {
        id: '6',
        name: 'Jazzy Frenchy',
        folder: 'Samples',
        file_path: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3',
        features: Array.from({ length: 100 }, () => Math.random())
    },
    {
        id: '7',
        name: 'Little Idea',
        folder: 'Samples',
        file_path: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3',
        features: Array.from({ length: 100 }, () => Math.random())
    },
    {
        id: '8',
        name: 'Buddy',
        folder: 'Samples',
        file_path: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3',
        features: Array.from({ length: 100 }, () => Math.random())
    }
];

async function getSongsFromMongo() {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) return null;

    try {
        // Dynamic import to prevent bundling errors if mongodb is not present
        const { MongoClient } = await import('mongodb');
        const client = new MongoClient(mongoUri, {
            serverSelectionTimeoutMS: 3000
        });
        await client.connect();
        const db = client.db('spotify_db');
        const collection = db.collection('audio_features');
        const docs = await collection.find({}, { projection: { _id: 1, file_path: 1 } }).toArray();
        await client.close();

        if (docs.length === 0) return null;

        return docs.map(doc => {
            const filePath = doc.file_path || '';
            const parts = filePath.replace(/\\/g, '/').split('/');
            const songName = (parts[parts.length - 1] || '').replace('.mp3', '');
            const folder = parts.length >= 2 ? parts[parts.length - 2] : '';
            return {
                id: doc._id.toString(),
                name: songName,
                folder: folder,
                file_path: filePath
            };
        });
    } catch (err) {
        console.error('MongoDB connection failed:', err.message);
        return null;
    }
}

exports.handler = async function (event, context) {
    const headers = {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
    };

    try {
        // Try MongoDB first, fall back to samples
        let songs = await getSongsFromMongo();

        if (!songs || songs.length === 0) {
            songs = SAMPLE_SONGS.map(s => ({
                id: s.id,
                name: s.name,
                folder: s.folder,
                file_path: s.file_path
            }));
        }

        return {
            statusCode: 200,
            headers,
            body: JSON.stringify({ songs })
        };
    } catch (err) {
        console.error('Error in songs handler:', err);
        return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ error: err.message })
        };
    }
};

// Export SAMPLE_SONGS for use by recommend function
exports.SAMPLE_SONGS = SAMPLE_SONGS;
