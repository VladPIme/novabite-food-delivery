import json

import pika

from src.core.config import settings


class MessageBus:
    def __init__(self):
        credentials = pika.PlainCredentials(settings.rabbitmq_user, settings.rabbitmq_password)
        self.parameters = pika.ConnectionParameters(
            host=settings.rabbitmq_host,
            port=settings.rabbitmq_port,
            credentials=credentials,
        )

    def publish(self, event_type: str, payload: dict) -> None:
        connection = pika.BlockingConnection(self.parameters)
        try:
            channel = connection.channel()
            channel.queue_declare(queue=settings.rabbitmq_queue, durable=True)
            body = json.dumps({"event_type": event_type, "payload": payload})
            channel.basic_publish(exchange="", routing_key=settings.rabbitmq_queue, body=body)
        finally:
            connection.close()
