// Netlify Function: /api/recommend/:song_id
// Returns song recommendations based on cosine similarity

const { SAMPLE_SONGS } = require('./songs');

function cosineSimilarity(vec1, vec2) {
    const minLen = Math.min(vec1.length, vec2.length);
    let dot = 0, mag1 = 0, mag2 = 0;

    for (let i = 0; i < minLen; i++) {
        dot += vec1[i] * vec2[i];
        mag1 += vec1[i] * vec1[i];
        mag2 += vec2[i] * vec2[i];
    }

    mag1 = Math.sqrt(mag1) || 1;
    mag2 = Math.sqrt(mag2) || 1;

    return dot / (mag1 * mag2);
}

function randomFeatures(length = 100) {
    return Array.from({ length }, () => Math.random());
}

async function getMongoData(songId) {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) return null;

    try {
        // Dynamic import to prevent bundling errors
        const { MongoClient, ObjectId } = await import('mongodb');
        const client = new MongoClient(mongoUri, {
            serverSelectionTimeoutMS: 3000
        });
        await client.connect();
        const db = client.db('spotify_db');
        const collection = db.collection('audio_features');

        let sourceSong = null;
        try {
            sourceSong = await collection.findOne({ _id: new ObjectId(songId) });
        } catch (e) {
            // songId might not be a valid ObjectId
        }

        let allSongs = [];
        if (sourceSong) {
            allSongs = await collection.find(
                { _id: { $ne: new ObjectId(songId) } },
                { projection: { _id: 1, file_path: 1, features: 1 } }
            ).toArray();
        }

        await client.close();

        if (!sourceSong) return null;
        return { sourceSong, allSongs };
    } catch (err) {
        console.error('MongoDB error:', err.message);
        return null;
    }
}

exports.handler = async function (event, context) {
    const headers = {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
    };

    try {
        // Extract song_id from the path
        // Path will be something like /.netlify/functions/recommend/3
        // or /api/recommend/3 (before redirect)
        const pathParts = event.path.replace(/\/$/, '').split('/');
        const songId = pathParts[pathParts.length - 1];

        if (!songId || songId === 'recommend') {
            return {
                statusCode: 400,
                headers,
                body: JSON.stringify({ error: 'Song ID is required' })
            };
        }

        // Try MongoDB first
        let sourceSong = null;
        let allSongs = [];
        const mongoData = await getMongoData(songId);

        if (mongoData) {
            sourceSong = mongoData.sourceSong;
            allSongs = mongoData.allSongs;
        }

        // Fallback to sample songs
        if (!sourceSong) {
            sourceSong = SAMPLE_SONGS.find(s => s.id === songId);
            if (!sourceSong) {
                return {
                    statusCode: 404,
                    headers,
                    body: JSON.stringify({ error: 'Song not found' })
                };
            }
            allSongs = SAMPLE_SONGS.filter(s => s.id !== songId);
        }

        // Calculate cosine similarity
        const vec1 = sourceSong.features || randomFeatures();

        const recommendations = allSongs.map(song => {
            const vec2 = song.features || randomFeatures();
            const similarity = cosineSimilarity(vec1, vec2);

            const songIdStr = song._id ? song._id.toString() : song.id;
            const filePath = song.file_path || '';
            const parts = filePath.replace(/\\/g, '/').split('/');
            const songName = song.name || (parts[parts.length - 1] || '').replace('.mp3', '');
            const folder = song.folder || (parts.length >= 2 ? parts[parts.length - 2] : '');

            return {
                id: songIdStr,
                name: songName,
                folder: folder,
                file_path: filePath,
                similarity: similarity
            };
        });

        // Sort by similarity descending, return top 5
        recommendations.sort((a, b) => b.similarity - a.similarity);

        return {
            statusCode: 200,
            headers,
            body: JSON.stringify({ recommendations: recommendations.slice(0, 5) })
        };
    } catch (err) {
        console.error('Error in recommend handler:', err);
        return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ error: err.message })
        };
    }
};
