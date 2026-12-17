from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from core.security import get_current_user, get_db
from db.models import Todo, TodoList, User
from schemas import ItemCreate, ItemOut, ItemUpdate, ListCreate, ListDetail, ListOut, ListRename, MessageResponse, ItemOrder

router = APIRouter(prefix="/lists", tags=["lists"])


def _get_owned(db: Session, user: User, list_id: int) -> TodoList:
    # Filtering by user_id means other users' lists look nonexistent (404, not 403).
    lst = db.scalar(select(TodoList).where(TodoList.id == list_id, TodoList.user_id == user.id))
    if lst is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "List not found")
    return lst


def _count(db: Session, list_id: int) -> int:
    return db.scalar(select(func.count(Todo.id)).where(Todo.list_id == list_id)) or 0


def _out(db: Session, lst: TodoList) -> ListOut:
    return ListOut(id=lst.id, name=lst.name, item_count=_count(db, lst.id), created_at=lst.created_at)


@router.post("", response_model=ListOut, status_code=status.HTTP_201_CREATED)
def create_list(body: ListCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lst = TodoList(name=body.name, user_id=user.id)
    db.add(lst)
    db.commit()
    db.refresh(lst)
    return _out(db, lst)


@router.get("", response_model=list[ListOut])
def get_lists(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.execute(
        select(TodoList, func.count(Todo.id))
        .outerjoin(Todo, Todo.list_id == TodoList.id)
        .where(TodoList.user_id == user.id)
        .group_by(TodoList.id)
        .order_by(TodoList.id)
    ).all()
    return [ListOut(id=l.id, name=l.name, item_count=c, created_at=l.created_at) for l, c in rows]


@router.get("/{list_id}", response_model=ListDetail)
def get_list(list_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lst = _get_owned(db, user, list_id)
    items = db.scalars(select(Todo).where(Todo.list_id == lst.id).order_by(Todo.position, Todo.id)).all()
    return ListDetail(
        id=lst.id, name=lst.name, item_count=len(items), created_at=lst.created_at,
        items=[ItemOut.model_validate(i) for i in items],
    )


@router.patch("/{list_id}", response_model=ListOut)
def rename_list(list_id: int, body: ListRename, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lst = _get_owned(db, user, list_id)
    lst.name = body.name
    db.commit()
    db.refresh(lst)
    return _out(db, lst)


@router.delete("/{list_id}", response_model=MessageResponse)
def delete_list(list_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(_get_owned(db, user, list_id))
    db.commit()
    return MessageResponse(message=f"List with id: {list_id} has been deleted successfully")


@router.post("/{list_id}/items", response_model=ItemOut, status_code=status.HTTP_201_CREATED)
def add_item(list_id: int, body: ItemCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lst = _get_owned(db, user, list_id)
    last = db.scalar(select(func.max(Todo.position)).where(Todo.list_id == lst.id))
    item = Todo(
        title=body.title, state=body.state, due_date=body.due_date, user_id=user.id, list_id=lst.id,
        position=0 if last is None else last + 1,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


def _get_item(db: Session, user: User, list_id: int, item_id: int) -> Todo:
    lst = _get_owned(db, user, list_id)
    item = db.scalar(select(Todo).where(Todo.id == item_id, Todo.list_id == lst.id))
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Item not found")
    return item


@router.get("/{list_id}/items", response_model=list[ItemOut])
def get_items(list_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lst = _get_owned(db, user, list_id)
    return db.scalars(select(Todo).where(Todo.list_id == lst.id).order_by(Todo.position, Todo.id)).all()


@router.put("/{list_id}/items/order", response_model=list[ItemOut])
def reorder_items(
    list_id: int, body: ItemOrder, user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    lst = _get_owned(db, user, list_id)
    items = {i.id: i for i in db.scalars(select(Todo).where(Todo.list_id == lst.id))}
    if len(body.item_ids) != len(set(body.item_ids)) or set(body.item_ids) != set(items):
        raise HTTPException(status.HTTP_409_CONFLICT, "The list changed. Reload and try again.")
    for position, item_id in enumerate(body.item_ids):
        items[item_id].position = position
    db.commit()
    return [items[item_id] for item_id in body.item_ids]


@router.get("/{list_id}/items/{item_id}", response_model=ItemOut)
def get_item(list_id: int, item_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _get_item(db, user, list_id, item_id)


@router.patch("/{list_id}/items/{item_id}", response_model=ItemOut)
def update_item(
    list_id: int, item_id: int, body: ItemUpdate,
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    item = _get_item(db, user, list_id, item_id)
    for field, value in body.model_dump(exclude_unset=True).items():
        if value is None and field != "due_date":
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"{field} cannot be null")
        setattr(item, field, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/{list_id}/items/{item_id}", response_model=MessageResponse)
def delete_item(list_id: int, item_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(_get_item(db, user, list_id, item_id))
    db.commit()
    return MessageResponse(message=f"Item with id: {item_id} has been deleted successfully")
