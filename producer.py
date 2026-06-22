from kafka import KafkaProducer
import json
from model import train_and_evaluate_model  # Import the function from model.py

# Initialize Kafka producer
producer = KafkaProducer(bootstrap_servers=['localhost:9092'],
                         value_serializer=lambda x: json.dumps(x).encode('utf-8'))

# Train and evaluate the model
model = train_and_evaluate_model()

# Generate recommendations using the trained model
recommendations = model.predict(input_data)

# Send recommendations to Kafka topic
producer.send('recommendations_topic', recommendations)
producer.flush()
