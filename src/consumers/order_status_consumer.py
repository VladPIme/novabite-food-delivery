import json
import time

import pika

from src.apps.orders.models import OrderStatus
from src.apps.orders.repository import OrderRepository
from src.core.config import settings
from src.db import models as _models  # noqa: F401
from src.db.session import SessionLocal


def resolve_next_status(payment_status: str) -> OrderStatus:
    if payment_status == "SUCCESS":
        return OrderStatus.PAID
    return OrderStatus.CANCELLED


def process_message(body: bytes) -> None:
    data = json.loads(body.decode("utf-8"))
    if data.get("event_type") != "payment_processed":
        return

    payload = data.get("payload", {})
    order_id = payload.get("order_id")
    payment_status = payload.get("payment_status")
    if not order_id or not payment_status:
        return

    with SessionLocal() as db:
        repository = OrderRepository(db)
        order = repository.get_by_id(int(order_id))
        if not order:
            return
        order.status = resolve_next_status(payment_status)
        repository.save(order)


def main() -> None:
    credentials = pika.PlainCredentials(settings.rabbitmq_user, settings.rabbitmq_password)
    parameters = pika.ConnectionParameters(
        host=settings.rabbitmq_host,
        port=settings.rabbitmq_port,
        credentials=credentials,
    )
    while True:
        try:
            connection = pika.BlockingConnection(parameters)
            channel = connection.channel()
            channel.queue_declare(queue=settings.rabbitmq_queue, durable=True)

            def callback(ch, method, properties, body):  # noqa: ANN001
                process_message(body)
                ch.basic_ack(delivery_tag=method.delivery_tag)

            channel.basic_consume(queue=settings.rabbitmq_queue, on_message_callback=callback)
            channel.start_consuming()
        except pika.exceptions.AMQPConnectionError:
            time.sleep(2)


if __name__ == "__main__":
    main()
