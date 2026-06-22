import tensorflow as tf
from sklearn.preprocessing import MinMaxScaler
from sklearn.model_selection import train_test_split
import pandas as pd
import numpy as np
from pymongo import MongoClient
from kafka import KafkaProducer  # Import KafkaProducer from kafka library

def train_and_evaluate_model():
    # Initialize MongoDB client and collection
    client = MongoClient('mongodb://localhost:27017/')
    db = client['spotify_db']
    collection = db['audio_features']

    # Fetch data from MongoDB and preprocess it for TensorFlow
    cursor = collection.find({})
    data = [(str(doc['_id']), doc['features'], doc['file_path']) for doc in cursor]

    # Convert data to pandas DataFrame
    df = pd.DataFrame(data, columns=['id', 'features', 'file_path'])

    # Ensure 'features' column contains consistent-sized arrays/lists
    max_features_len = max(len(x) for x in df['features'])
    df['features'] = df['features'].apply(lambda x: x + [0] * (max_features_len - len(x)) if len(x) < max_features_len else x)

    # Split data into training and testing sets
    train_df, test_df = train_test_split(df, test_size=0.2, random_state=42)

    # Flatten and reshape features for MinMaxScaler
    train_features = np.array(train_df['features'].tolist())
    train_features = np.reshape(train_features, (train_features.shape[0], -1))  # Reshape to 2D array

    # Scale features using MinMaxScaler
    scaler = MinMaxScaler()
    train_features_scaled = scaler.fit_transform(train_features)

    # Define the neural network model using TensorFlow/Keras
    model = tf.keras.Sequential([
        tf.keras.layers.Input(shape=(max_features_len,)),  # Input layer matching feature size
        tf.keras.layers.Dense(128, activation='relu'),
        tf.keras.layers.Dense(64, activation='relu'),
        tf.keras.layers.Dense(1, activation='sigmoid')
    ])

    # Compile the model with appropriate optimizer and loss function
    model.compile(optimizer='adam', loss='mean_squared_error')

    # Convert data to TensorFlow Dataset
    train_dataset = tf.data.Dataset.from_tensor_slices((
        train_features_scaled,
        train_features_scaled  # Assuming features are used as both input and target
    )).batch(64)

    # Train the model
    model.fit(train_dataset, epochs=10)

    # Evaluate the model on the test set (similarly preprocess test data if needed)
    test_features = np.array(test_df['features'].tolist())
    test_features = np.reshape(test_features, (test_features.shape[0], -1))  # Reshape to 2D array

    test_features_scaled = scaler.transform(test_features)

    test_dataset = tf.data.Dataset.from_tensor_slices((
        test_features_scaled,
        test_features_scaled  # Assuming features are used as both input and target
    )).batch(64)

    loss = model.evaluate(test_dataset)
    print(f'Test Loss: {loss}')

    # Initialize Kafka producer to send model predictions
    producer = KafkaProducer(bootstrap_servers=['localhost:9092'])

    # Example: Get predictions and send them to a Kafka topic
    predictions = model.predict(test_features_scaled)
    for prediction in predictions:
        producer.send('model_predictions', str(prediction[0]).encode('utf-8'))

    producer.flush()

    # Return the trained model for later use
    return model
