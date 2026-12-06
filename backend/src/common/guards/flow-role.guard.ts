import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FlowRole, UserRole } from '@prisma/client';
import { AuthenticatedRequest, FLOW_ROLES_KEY } from '../decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FlowRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const allowedRoles = this.reflector.getAllAndOverride<FlowRole[]>(FLOW_ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!allowedRoles || allowedRoles.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = req.user;
    if (!user) {
      throw new ForbiddenException({ code: 'AUTH_REQUIRED', message: 'Sign in required.' });
    }

    const rawId = req.params.id ?? req.params.flowId;
    const flowId = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!flowId) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }

    const flow = await this.prisma.flow.findUnique({
      where: { id: flowId },
      select: { id: true, ownerId: true },
    });

    if (!flow) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }

    if (user.role === UserRole.ADMIN) {
      return true;
    }

    if (flow.ownerId === user.id && allowedRoles.includes(FlowRole.OWNER)) {
      return true;
    }

    const collab = await this.prisma.flowCollaborator.findFirst({
      where: {
        flowId,
        OR: [{ userId: user.id }, { inviteEmail: user.email }],
      },
    });

    if (collab && allowedRoles.includes(collab.role)) {
      return true;
    }

    throw new ForbiddenException({
      code: 'FLOW_FORBIDDEN',
      message: 'You do not have permission to manage this Flow.',
    });
  }
}
