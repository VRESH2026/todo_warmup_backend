from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.security import get_current_user, get_db
from db.models import Todo, User
from schemas import MessageResponse, TaskCreate, TaskCreated, TaskOut, TaskUpdate

router = APIRouter(prefix="/tasks", tags=["tasks"])


def _get_owned(db: Session, user: User, task_id: int) -> Todo:
    # Filtering by user_id means other users' tasks look nonexistent (404, not 403).
    task = db.scalar(select(Todo).where(Todo.id == task_id, Todo.user_id == user.id))
    if task is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Task not found")
    return task


@router.post("", response_model=TaskCreated, status_code=status.HTTP_201_CREATED)
def create_task(body: TaskCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    task = Todo(title=body.title, state=body.state, user_id=user.id)
    db.add(task)
    db.commit()
    db.refresh(task)
    return TaskCreated(message=f"Task with id: {task.id} has been created successfully", task=task)


@router.get("", response_model=list[TaskOut])
def list_tasks(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(Todo).where(Todo.user_id == user.id).order_by(Todo.id)).all()


@router.get("/{task_id}", response_model=TaskOut)
def get_task(task_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _get_owned(db, user, task_id)


@router.patch("/{task_id}", response_model=TaskOut)
def update_task(task_id: int, body: TaskUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    task = _get_owned(db, user, task_id)
    for field, value in body.model_dump(exclude_unset=True).items():
        if value is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"{field} cannot be null")
        setattr(task, field, value)
    db.commit()
    db.refresh(task)
    return task


@router.delete("/{task_id}", response_model=MessageResponse)
def delete_task(task_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(_get_owned(db, user, task_id))
    db.commit()
    return MessageResponse(message=f"Task with id: {task_id} has been deleted successfully")
