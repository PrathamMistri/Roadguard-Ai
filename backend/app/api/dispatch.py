from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional

from app.database.session import get_db
from app.models.dispatch import Dispatch, DispatchStatus
from app.schemas.dispatch import DispatchResponse, DispatchCreate, DispatchActionRequest
from app.auth.dependencies import get_current_user, require_role
from app.models.user import User, UserRole
from app.dispatch.engine import DispatchEngine

router = APIRouter(prefix="/dispatch", tags=["Dispatch"])

@router.get("", response_model=List[DispatchResponse])
def get_dispatches(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return db.query(Dispatch).order_by(Dispatch.dispatched_at.desc()).all()

@router.post("", response_model=DispatchResponse)
async def create_dispatch(
    req: DispatchCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR]))
):
    dispatch = await DispatchEngine.dispatch_ambulance(
        db,
        accident_id=req.accident_id,
        ambulance_id=req.ambulance_id,
        manual_override=req.manual_override
    )
    if not dispatch:
        raise HTTPException(status_code=400, detail="No available ambulances could be dispatched")
    return dispatch

@router.post("/{dispatch_id}/accept", response_model=DispatchResponse)
async def accept_dispatch(
    dispatch_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR, UserRole.AMBULANCE_DRIVER]))
):
    try:
        dispatch = await DispatchEngine.handle_driver_response(db, dispatch_id, accepted=True)
        return dispatch
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/{dispatch_id}/reject", response_model=DispatchResponse)
async def reject_dispatch(
    dispatch_id: int,
    action: DispatchActionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR, UserRole.AMBULANCE_DRIVER]))
):
    try:
        dispatch = await DispatchEngine.handle_driver_response(
            db, dispatch_id, accepted=False, rejection_reason=action.rejection_reason
        )
        return dispatch
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
