from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Food Delivery QA"
    app_env: str = "dev"
    app_host: str = "0.0.0.0"
    app_port: int = 8000
    app_debug: bool = True

    database_url: str = "sqlite:///./app.db"
    jwt_secret_key: str = "change_me_please"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60

    rabbitmq_host: str = "localhost"
    rabbitmq_port: int = 5672
    rabbitmq_user: str = "guest"
    rabbitmq_password: str = "guest"
    rabbitmq_queue: str = "order_events"

    model_config = SettingsConfigDict(env_file=".env", case_sensitive=False)


settings = Settings()
