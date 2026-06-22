from flask import Flask, render_template, request, jsonify, send_file, redirect
import os
import sys
import random
sys.stdout.reconfigure(encoding='utf-8')

app = Flask(__name__, 
            static_folder='public/static', 
            template_folder='public',
            static_url_path='/static')

@app.route('/health')
def health():
    return jsonify({"status": "ok", "message": "Flask is running!"})

# Sample songs for testing
SAMPLE_SONGS = [
    {
        'id': '1',
        'name': 'Acoustic Breeze',
        'folder': 'Samples',
        'file_path': 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
        'features': [random.random() for _ in range(100)]
    },
    {
        'id': '2',
        'name': 'Summer Walk',
        'folder': 'Samples',
        'file_path': 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
        'features': [random.random() for _ in range(100)]
    },
    {
        'id': '3',
        'name': 'Creative Minds',
        'folder': 'Samples',
        'file_path': 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
        'features': [random.random() for _ in range(100)]
    },
    {
        'id': '4',
        'name': 'Hey',
        'folder': 'Samples',
        'file_path': 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3',
        'features': [random.random() for _ in range(100)]
    },
    {
        'id': '5',
        'name': 'Ukulele',
        'folder': 'Samples',
        'file_path': 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3',
        'features': [random.random() for _ in range(100)]
    },
    {
        'id': '6',
        'name': 'Jazzy Frenchy',
        'folder': 'Samples',
        'file_path': 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3',
        'features': [random.random() for _ in range(100)]
    },
    {
        'id': '7',
        'name': 'Little Idea',
        'folder': 'Samples',
        'file_path': 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3',
        'features': [random.random() for _ in range(100)]
    },
    {
        'id': '8',
        'name': 'Buddy',
        'folder': 'Samples',
        'file_path': 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3',
        'features': [random.random() for _ in range(100)]
    },
]

# Global state for MongoDB
_mongo_client = None
_db = None
_collection = None
USE_MONGODB = False

def get_db_collection():
    """Lazy-load MongoDB connection"""
    global _mongo_client, _db, _collection, USE_MONGODB
    print(f"[DEBUG get_db_collection] Called. _mongo_client is None: {_mongo_client is None}, USE_MONGODB: {USE_MONGODB}")
    if _mongo_client is not None:
        print(f"[DEBUG get_db_collection] Returning cached collection: {_collection}")
        return _collection
    
    try:
        from pymongo import MongoClient
        mongo_uri = os.environ.get('MONGODB_URI', 'mongodb://localhost:27017/')
        print(f"[DEBUG get_db_collection] MONGODB_URI set: {bool(os.environ.get('MONGODB_URI'))}")
        print(f"[DEBUG get_db_collection] URI starts with: {mongo_uri[:30]}...")
        # Use a short timeout for cloud functions
        _mongo_client = MongoClient(mongo_uri, serverSelectionTimeoutMS=2000)
        print("[DEBUG get_db_collection] MongoClient created, attempting ping...")
        _mongo_client.admin.command('ping')
        print("[DEBUG get_db_collection] ✅ Ping successful!")
        
        _db = _mongo_client['spotify_db']
        _collection = _db['audio_features']
        USE_MONGODB = True
        print(f"[DEBUG get_db_collection] ✅ Connected to MongoDB. Collection: {_collection}")
        return _collection
    except Exception as e:
        print(f"[DEBUG get_db_collection] ❌ MongoDB connection failed: {e}")
        import traceback
        traceback.print_exc()
        USE_MONGODB = False
        return None

@app.route('/')
@app.route('/api/')
def home():
    return render_template('index.html')

@app.route('/api/songs')
@app.route('/songs') # Handle Nexlify redirect which might strip /api
def get_songs():
    """Get all songs from MongoDB or sample data"""
    print("\n" + "=" * 40)
    print("[DEBUG get_songs] ===== /api/songs endpoint hit =====")
    try:
        coll = get_db_collection()
        songs = []
        print(f"[DEBUG get_songs] USE_MONGODB: {USE_MONGODB}, coll is None: {coll is None}")
        
        if USE_MONGODB and coll is not None:
            print("[DEBUG get_songs] Querying MongoDB...")
            cursor = coll.find({}, {'_id': 1, 'file_path': 1})
            for doc in cursor:
                file_path = doc.get('file_path', '')
                song_name = os.path.basename(file_path).replace('.mp3', '')
                folder = os.path.basename(os.path.dirname(file_path))
                songs.append({
                    'id': str(doc['_id']),
                    'name': song_name,
                    'folder': folder,
                    'file_path': file_path
                })
            print(f"[DEBUG get_songs] MongoDB returned {len(songs)} songs")
        
        # Fallback to sample data if Mongo is empty or unavailable
        if len(songs) == 0:
            print(f"[DEBUG get_songs] Using SAMPLE_SONGS fallback ({len(SAMPLE_SONGS)} songs)")
            songs = [{'id': s['id'], 'name': s['name'], 'folder': s['folder'], 'file_path': s['file_path']} for s in SAMPLE_SONGS]
        
        response_data = {'songs': songs}
        print(f"[DEBUG get_songs] ✅ Returning {len(songs)} songs")
        print(f"[DEBUG get_songs] First song: {songs[0] if songs else 'NONE'}")
        print("=" * 40)
        return jsonify(response_data)
    except Exception as e:
        import traceback
        print(f"[DEBUG get_songs] ❌ ERROR: {str(e)}")
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500

@app.route('/audio/<path:filepath>')
def serve_audio(filepath):
    """Serve audio files or redirect to external URL"""
    try:
        # Check if it's an external URL (for sample songs)
        if filepath.startswith('http://') or filepath.startswith('https://'):
            return redirect(filepath)
        
        # Handle local files (only relevant for local testing)
        if os.path.exists(filepath):
            return send_file(filepath, mimetype='audio/mpeg')
            
        return jsonify({'error': 'File not found'}), 404
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/recommend/<song_id>')
@app.route('/recommend/<song_id>') # Handle Netlify redirect
def get_recommendations(song_id):
    """Get song recommendations based on song ID"""
    try:
        coll = get_db_collection()
        
        # Get source song
        source_song = None
        if USE_MONGODB and coll is not None:
            from bson.objectid import ObjectId
            try:
                source_song = coll.find_one({'_id': ObjectId(song_id)})
            except:
                source_song = None
        
        # Fallback to sample songs
        if not source_song:
            source_song = next((s for s in SAMPLE_SONGS if s['id'] == song_id), None)
            
        if not source_song:
            return jsonify({'error': 'Song not found'}), 404

        # Get all songs to compare
        all_songs = []
        if USE_MONGODB and coll is not None:
            all_songs = list(coll.find({'_id': {'$ne': ObjectId(song_id)}}, {'_id': 1, 'file_path': 1, 'features': 1}))
        
        # If Mongo empty or failed, use samples
        if not all_songs:
            all_songs = [s for s in SAMPLE_SONGS if s['id'] != song_id]

        # Calculate similarity (Pure Python)
        recommendations = []
        vec1 = source_song.get('features', [])
        
        # Ensure vec1 is a list of floats
        if not vec1: 
            # If no features, generate random ones for demo
            vec1 = [random.random() for _ in range(100)]
        elif not isinstance(vec1, list):
            # Handle if it's stored as something else
             vec1 = list(vec1)

        # Pre-calculate magnitude of vec1
        mag1 = sum(x*x for x in vec1) ** 0.5
        if mag1 == 0: mag1 = 1

        for song in all_songs:
            vec2 = song.get('features', [])
            if not vec2:
                 vec2 = [random.random() for _ in range(100)]
            elif not isinstance(vec2, list):
                vec2 = list(vec2)
            
            # Pad if lengths differ (simple truncation/padding logic for demo)
            min_len = min(len(vec1), len(vec2))
            
            # Dot product
            dot = sum(vec1[i]*vec2[i] for i in range(min_len))
            
            # Magnitude of vec2
            mag2 = sum(x*x for x in vec2) ** 0.5
            if mag2 == 0: mag2 = 1
            
            similarity = dot / (mag1 * mag2)
            
            song_id_str = str(song['_id']) if '_id' in song else song['id']
            file_path = song.get('file_path', '')
            
            recommendations.append({
                'id': song_id_str,
                'name': song.get('name', os.path.basename(file_path).replace('.mp3', '')),
                'folder': song.get('folder', os.path.basename(os.path.dirname(file_path))),
                'file_path': file_path,
                'similarity': float(similarity)
            })
            
        recommendations.sort(key=lambda x: x['similarity'], reverse=True)
        
        return jsonify({'recommendations': recommendations[:5]})
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)
