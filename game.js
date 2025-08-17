// Variáveis globais
let boostUsed = false;
let checkpointHistory = [];
let simulationRunning = false;
let animationId = null;
let trails = [];

// Elementos DOM
let playerPod, opponentPod, checkpoint, target, track, commandLog, boostIndicator;

// Função de inicialização
function initializeElements() {
    playerPod = document.getElementById('playerPod');
    opponentPod = document.getElementById('opponentPod');
    checkpoint = document.getElementById('checkpoint');
    target = document.getElementById('target');
    track = document.getElementById('track');
    commandLog = document.getElementById('commandLog');
    boostIndicator = document.getElementById('boostIndicator');
    
    // Verificar se todos os elementos existem
    if (!playerPod || !opponentPod || !checkpoint || !target || !track) {
        console.error('Erro: Elementos DOM não encontrados!');
        return false;
    }
    
    return true;
}

// Função para sincronizar controles (slider <-> input)
function syncControls() {
    const controls = [
        { slider: 'podX', input: 'podXVal' },
        { slider: 'podY', input: 'podYVal' },
        { slider: 'checkX', input: 'checkXVal' },
        { slider: 'checkY', input: 'checkYVal' },
        { slider: 'oppX', input: 'oppXVal' },
        { slider: 'oppY', input: 'oppYVal' }
    ];
    
    controls.forEach(control => {
        const slider = document.getElementById(control.slider);
        const input = document.getElementById(control.input);
        
        if (slider && input) {
            // Slider atualiza input
            slider.addEventListener('input', function() {
                input.value = slider.value;
                if (!simulationRunning) {
                    updateVisualization();
                }
            });
            
            // Input atualiza slider
            input.addEventListener('input', function() {
                // Validar limites
                let value = parseInt(input.value);
                const min = parseInt(input.min);
                const max = parseInt(input.max);
                
                if (isNaN(value)) value = min;
                if (value < min) value = min;
                if (value > max) value = max;
                
                input.value = value;
                slider.value = value;
                
                if (!simulationRunning) {
                    updateVisualization();
                }
            });
        } else {
            console.error(`Controle não encontrado: ${control.slider} ou ${control.input}`);
        }
    });
}

// Função para obter valores dos inputs de forma segura
function getInputValue(id, defaultValue = 0) {
    const element = document.getElementById(id);
    if (!element) {
        console.warn(`Elemento ${id} não encontrado, usando valor padrão: ${defaultValue}`);
        return defaultValue;
    }
    
    const value = parseInt(element.value);
    return isNaN(value) ? defaultValue : value;
}

// Algoritmo de corrida (adaptado do código original)
function calculateMove() {
    try {
        const x = getInputValue('podXVal', 100);
        const y = getInputValue('podYVal', 300);
        const nextCheckpointX = getInputValue('checkXVal', 600);
        const nextCheckpointY = getInputValue('checkYVal', 200);
        const opponentX = getInputValue('oppXVal', 400);
        const opponentY = getInputValue('oppYVal', 350);

        // Calcula distância e ângulo
        const nextCheckpointDist = Math.hypot(nextCheckpointX - x, nextCheckpointY - y);
        const nextCheckpointAngle = Math.atan2(nextCheckpointY - y, nextCheckpointX - x) * 180 / Math.PI;

        // Histórico de checkpoints
        checkpointHistory.push({x: nextCheckpointX, y: nextCheckpointY});
        if (checkpointHistory.length > 3) checkpointHistory.shift();

        // Lookahead dinâmico
        let lookAheadFactor = Math.min(0.7, nextCheckpointDist / 10000);
        lookAheadFactor *= Math.max(0.2, Math.cos(nextCheckpointAngle * Math.PI / 180));
        
        let targetX = nextCheckpointX;
        let targetY = nextCheckpointY;

        for (let i = 0; i < checkpointHistory.length - 1; i++) {
            const dx = checkpointHistory[i+1].x - checkpointHistory[i].x;
            const dy = checkpointHistory[i+1].y - checkpointHistory[i].y;
            targetX += dx * lookAheadFactor * (0.8 - 0.2*i);
            targetY += dy * lookAheadFactor * (0.8 - 0.2*i);
        }

        // Drift adaptativo
        const driftStrength = Math.min(500, nextCheckpointDist / 2);
        const driftFactor = Math.sin(nextCheckpointAngle * Math.PI / 180) * driftStrength;
        targetX -= driftFactor * Math.max(0.3, Math.cos(nextCheckpointAngle * Math.PI / 180));

        // Evasão de oponente
        const opponentDist = Math.hypot(opponentX - x, opponentY - y);
        if (opponentDist < 800) {
            const avoidFactor = 200 / opponentDist;
            targetX += (opponentX > x ? -avoidFactor : avoidFactor);
        }

        // Thrust adaptativo
        let thrust;
        const angleAbs = Math.abs(nextCheckpointAngle);
        if (angleAbs > 90) thrust = 20;
        else if (angleAbs > 45) thrust = 50;
        else if (nextCheckpointDist < 1200) thrust = 30;
        else thrust = 100;

        // BOOST estratégico
        let command = `${Math.round(targetX)} ${Math.round(targetY)} `;
        let isBoost = false;
        
        if (!boostUsed && nextCheckpointDist > 5000 && angleAbs < 5) {
            command += 'BOOST';
            boostUsed = true;
            isBoost = true;
        } else {
            thrust = Math.max(thrust, 20);
            command += thrust;
        }

        return {
            targetX: Math.max(0, Math.min(800, Math.round(targetX))),
            targetY: Math.max(0, Math.min(600, Math.round(targetY))),
            thrust,
            command,
            distance: Math.round(nextCheckpointDist),
            angle: Math.round(nextCheckpointAngle),
            opponentDist: Math.round(opponentDist),
            isBoost
        };
    } catch (error) {
        console.error('Erro no cálculo:', error);
        return {
            targetX: 400,
            targetY: 300,
            thrust: 50,
            command: '400 300 50',
            distance: 0,
            angle: 0,
            opponentDist: 0,
            isBoost: false
        };
    }
}

function updateVisualization() {
    try {
        const x = getInputValue('podXVal', 100);
        const y = getInputValue('podYVal', 300);
        const checkX = getInputValue('checkXVal', 600);
        const checkY = getInputValue('checkYVal', 200);
        const oppX = getInputValue('oppXVal', 400);
        const oppY = getInputValue('oppYVal', 350);

        const result = calculateMove();

        // Atualizar posições dos elementos
        if (playerPod) {
            playerPod.style.left = x + 'px';
            playerPod.style.top = y + 'px';
        }
        
        if (opponentPod) {
            opponentPod.style.left = oppX + 'px';
            opponentPod.style.top = oppY + 'px';
        }
        
        if (checkpoint) {
            checkpoint.style.left = checkX + 'px';
            checkpoint.style.top = checkY + 'px';
        }
        
        if (target) {
            target.style.left = result.targetX + 'px';
            target.style.top = result.targetY + 'px';
        }

        // Adicionar rastro apenas durante simulação
        if (simulationRunning) {
            addTrail(x, y);
        }

        // Atualizar estatísticas
        updateStats(result);

        // Mostrar boost se ativado
        if (result.isBoost) {
            showBoost();
        }

        // Log de comando
        addLog(result.command);
        
    } catch (error) {
        console.error('Erro na visualização:', error);
    }
}

function updateStats(result) {
    const stats = [
        { id: 'distance', value: result.distance },
        { id: 'angle', value: result.angle + '°' },
        { id: 'thrust', value: result.thrust },
        { id: 'boostStatus', value: boostUsed ? 'Sim' : 'Não' },
        { id: 'oppDistance', value: result.opponentDist }
    ];

    stats.forEach(stat => {
        const element = document.getElementById(stat.id);
        if (element) {
            element.textContent = stat.value;
        }
    });
}

function addTrail(x, y) {
    if (!track) return;
    
    const trail = document.createElement('div');
    trail.className = 'trail';
    trail.style.left = x + 'px';
    trail.style.top = y + 'px';
    track.appendChild(trail);

    trails.push(trail);
    
    // Limitar número de rastros
    if (trails.length > 50) {
        const oldTrail = trails.shift();
        if (oldTrail && oldTrail.parentNode) {
            oldTrail.parentNode.removeChild(oldTrail);
        }
    }

    // Remover rastro após um tempo
    setTimeout(() => {
        if (trail && trail.parentNode) {
            trail.parentNode.removeChild(trail);
        }
    }, 2000);
}

function addLog(command) {
    if (!commandLog) return;
    
    const logEntry = document.createElement('div');
    logEntry.className = 'log-entry';
    logEntry.textContent = `> ${command}`;
    commandLog.appendChild(logEntry);
    commandLog.scrollTop = commandLog.scrollHeight;

    // Limitar número de entradas no log
    if (commandLog.children.length > 20) {
        commandLog.removeChild(commandLog.firstChild);
    }
}

function showBoost() {
    if (!boostIndicator) return;
    
    boostIndicator.classList.add('active');
    setTimeout(() => {
        boostIndicator.classList.remove('active');
    }, 1000);
}

// Funções de controle da simulação
function startSimulation() {
    if (simulationRunning) return;
    
    simulationRunning = true;
    console.log('Simulação iniciada');
    
    function animate() {
        if (!simulationRunning) return;
        
        updateVisualization();
        animationId = requestAnimationFrame(animate);
    }
    
    animate();
}

function stopSimulation() {
    simulationRunning = false;
    console.log('Simulação parada');
    
    if (animationId) {
        cancelAnimationFrame(animationId);
        animationId = null;
    }
}

function resetSimulation() {
    console.log('Reset da simulação');
    
    // Parar simulação
    stopSimulation();
    
    // Reset variáveis
    boostUsed = false;
    checkpointHistory = [];
    
    // Limpar rastros
    trails.forEach(trail => {
        if (trail && trail.parentNode) {
            trail.parentNode.removeChild(trail);
        }
    });
    trails = [];
    
    // Limpar log
    if (commandLog) {
        commandLog.innerHTML = '';
    }
    
    // Reset valores dos inputs
    const resetValues = [
        { id: 'podXVal', value: 100 },
        { id: 'podYVal', value: 300 },
        { id: 'checkXVal', value: 600 },
        { id: 'checkYVal', value: 200 },
        { id: 'oppXVal', value: 400 },
        { id: 'oppYVal', value: 350 }
    ];
    
    resetValues.forEach(item => {
        const element = document.getElementById(item.id);
        const slider = document.getElementById(item.id.replace('Val', ''));
        
        if (element) element.value = item.value;
        if (slider) slider.value = item.value;
    });
    
    // Atualizar visualização
    updateVisualization();
}

// Inicialização quando DOM estiver pronto
document.addEventListener('DOMContentLoaded', function() {
    console.log('DOM carregado, inicializando...');
    
    if (!initializeElements()) {
        console.error('Falha na inicialização dos elementos DOM');
        return;
    }
    
    // Configurar sincronização dos controles
    syncControls();
    
    // Atualização inicial
    updateVisualization();
    
    console.log('Simulador inicializado com sucesso!');
});

// Tratamento de erros globais
window.addEventListener('error', function(e) {
    console.error('Erro global:', e.error);
});