import asyncio
from sqlalchemy.future import select
from database import AsyncSessionLocal, engine, Base
from models import User
from auth import get_password_hash


DEMO_USERS = [
    {
        "id": "user-001",
        "employee_id": "ASHA001",
        "role": "asha",
        "full_name": "Kalyani Dash",
        "location": "Village Alpha",
        "district": "Puri",
    },
    {
        "id": "dcf7b256-c22d-4156-be19-b0ef720aad2a",
        "employee_id": "ASHA002",
        "role": "asha",
        "full_name": "Sunita Patil",
        "location": "Miraj",
        "district": "Sangli",
    },
    {
        "id": "seed-asha-001",
        "employee_id": "ASHA003",
        "role": "asha",
        "full_name": "Meera Koli",
        "location": "Village Beta",
        "district": "Odisha",
    },
    {
        "id": "7d7b55ef-a720-45b0-b029-62ffcfa48bbb",
        "employee_id": "ASHA004",
        "role": "asha",
        "full_name": "Anita Ghosh",
        "location": "Village Gamma",
        "district": "Balangir",
    },
    {
        "id": "tho-001",
        "employee_id": "THO001",
        "role": "tho",
        "full_name": "Dr. Pradhan",
        "location": "District HQ",
        "district": "Puri",
    },
]


async def seed_demo_users(session):
    password_hash = get_password_hash("password")
    seeded = []

    for user_data in DEMO_USERS:
        query = select(User).where(User.id == user_data["id"])
        result = await session.execute(query)
        user = result.scalar_one_or_none()

        if user is None:
            query = select(User).where(User.employee_id == user_data["employee_id"])
            result = await session.execute(query)
            user = result.scalar_one_or_none()

        if user is None:
            session.add(User(
                id=user_data["id"],
                employee_id=user_data["employee_id"],
                role=user_data["role"],
                password_hash=password_hash,
                full_name=user_data["full_name"],
                location=user_data["location"],
                district=user_data["district"],
            ))
        else:
            user.employee_id = user_data["employee_id"]
            user.role = user_data["role"]
            user.password_hash = password_hash
            user.full_name = user_data["full_name"]
            user.location = user_data["location"]
            user.district = user_data["district"]

        seeded.append(user_data["employee_id"])

    await session.commit()
    return seeded

async def seed_users():
    # Make sure tables exist
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        
    async with AsyncSessionLocal() as session:
        seeded = await seed_demo_users(session)
        print("Successfully added demo users:")
        for employee_id in seeded:
            print(f"- {employee_id} | Pass: password")

if __name__ == "__main__":
    asyncio.run(seed_users())
